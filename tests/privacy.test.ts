import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { build } from 'vite';
import { Window } from 'happy-dom';
import { ParentGate } from '../src/engine/parentGate.ts';

let win: Window;
const errors: unknown[] = [];
before(async () => {
  win = new Window({ url: 'http://localhost/', width: 430, height: 932 });
  win.document.write('<!doctype html><html><body><div id="app"></div><div id="modal"></div><div id="toast"></div></body></html>');
  const g = globalThis as any;
  for (const k of ['window', 'document', 'navigator', 'localStorage', 'HTMLElement', 'HTMLInputElement', 'HTMLSelectElement', 'HTMLFormElement', 'HTMLButtonElement', 'HTMLCanvasElement', 'Element', 'Event', 'KeyboardEvent', 'CustomEvent']) {
    try { Object.defineProperty(g, k, { value: k === 'window' ? win : (win as any)[k], configurable: true, writable: true }); } catch { /* ignore */ }
  }
  g.requestAnimationFrame = () => 0;
  g.cancelAnimationFrame = () => {};
  win.HTMLCanvasElement.prototype.getContext = (() => null) as any;
  const result = await build({ configFile: false, logLevel: 'silent', plugins: [{
    name: 'ignore-css', enforce: 'pre',
    resolveId(id) { if (id.endsWith('.css')) return '\0empty-css'; },
    load(id) { if (id === '\0empty-css') return 'export default {}'; },
  }], build: { write: false, lib: { entry: join(process.cwd(), 'src/main.ts'), formats: ['iife'], name: 'App' } } });
  const out = Array.isArray(result) ? result[0] : result;
  if (!('output' in out)) throw new Error('Build failed');
  const chunk = out.output[0];
  if (chunk.type !== 'chunk') throw new Error('Missing bundle');
  try { win.eval(chunk.code); } catch (e) { errors.push(e); throw e; }
});
after(async () => { await win?.happyDOM.close(); });

function click(selector: string) {
  const el = win.document.querySelector(selector) as any;
  assert.ok(el, 'Missing element: ' + selector);
  el.click();
}
function externalLinks(): string[] {
  return [...win.document.querySelectorAll('a[href], [href], [src]')].map(e => e.getAttribute('href') || e.getAttribute('src') || '')
    .filter(u => /^(https?:|mailto:|tel:|\/\/)/i.test(u));
}

test('parental math gate randomizes questions and rejects incorrect answers', () => {
  const gate = new ParentGate(() => .5);
  assert.equal(gate.unlocked, false);
  assert.equal(gate.submit('1'), false);
  assert.equal(gate.submit(''), false);
  assert.equal(gate.submit(String(gate.challenge.a * gate.challenge.b)), true);
  gate.lock();
  assert.equal(gate.unlocked, false);
});

test('main DOM has no ungated outbound links across app views', async () => {
  for (const place of ['town', 'studio', 'stage', 'shop', 'plaza', 'friends']) {
    click(`.quickbar [data-place="${place}"]`);
    await new Promise(r => setTimeout(r, 0));
    assert.deepEqual(externalLinks(), []);
    const subs = [...win.document.querySelectorAll('.subnav [data-view]')].map(e => e.getAttribute('data-view')!);
    for (const v of subs) {
      click(`.subnav [data-view="${v}"]`);
      await new Promise(r => setTimeout(r, 0));
      assert.deepEqual(externalLinks(), []);
    }
  }
});

test('Parent Zone reveals external links only after solving the gate and relocks', () => {
  click('[data-act="parents"]');
  assert.deepEqual(externalLinks(), []);
  const q = win.document.querySelector('.gate-question')!.textContent!;
  const [a, b] = q.match(/\d+/g)!.map(Number);
  (win.document.querySelector('#gate-answer') as any).value = String(a * b);
  win.document.querySelector('#gate-form')!.dispatchEvent(new win.Event('submit', { bubbles: true, cancelable: true }) as any);
  assert.ok(externalLinks().includes('https://level29ent.com/beta'));
  assert.match(win.document.querySelector('#modal')!.textContent!, /camera/i);
  click('[data-act="parent-close"]');
  assert.deepEqual(externalLinks(), []);
});

test('native permission templates and privacy pages cover microphone and camera', () => {
  const ios = readFileSync('native-config/ios-info-plist-snippet.xml', 'utf8');
  const android = readFileSync('native-config/android-manifest-snippet.xml', 'utf8');
  assert.match(ios, /NSMicrophoneUsageDescription/);
  assert.match(ios, /NSCameraUsageDescription/);
  assert.match(android, /android.permission.RECORD_AUDIO/);
  assert.match(android, /android.permission.CAMERA/);
  const privacy = readFileSync('privacy.html', 'utf8');
  assert.match(privacy, /microphone/i);
  assert.match(privacy, /camera/i);
  assert.match(privacy, /never uploaded/);
  assert.match(privacy, /Friend Jam/);
  assert.ok(existsSync('support.html'));
});

test('source and bundled pages contain no external network calls or trackers', () => {
  const walk = (dir: string): string[] => readdirSync(dir, { withFileTypes: true }).flatMap(e =>
    e.isDirectory() ? walk(join(dir, e.name)) : [join(dir, e.name)]);
  const files = [...walk('src'), 'index.html', 'privacy.html', 'support.html', 'public/manifest.webmanifest'];
  for (const f of files) {
    const text = readFileSync(f, 'utf8');
    assert.doesNotMatch(text, /\bfetch\s*\(|XMLHttpRequest|new\s+WebSocket|sendBeacon|googletagmanager|google-analytics|fonts\.googleapis|admob|firebase/i, f);
    const urls = text.match(/https?:\/\/[^\s'"<>`)]+/g) ?? [];
    for (const u of urls) assert.ok(['https://level29ent.com', 'https://level29ent.com/beta'].includes(u), f + ': ' + u);
  }
  assert.match(readFileSync('index.html', 'utf8'), /Content-Security-Policy/);
});
