import { build } from 'vite';
import { createRequire } from 'node:module';
import { mkdir, writeFile, copyFile } from 'node:fs/promises';
import { resolve } from 'node:path';

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_PATH || '/tmp/eval-bitb/deps/node_modules/playwright-core');
const bundled = await build({ configFile: false, logLevel: 'silent', build: { write: false, lib: { entry: resolve('src/engine/avatar.ts'), name: 'Avatar', formats: ['iife'] } } });
const output = Array.isArray(bundled) ? bundled[0] : bundled;
const code = output.output[0].code;
const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const page = await browser.newPage();
await page.addScriptTag({ content: code });
const data = await page.evaluate(() => {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 1024;
  const c = canvas.getContext('2d');
  const g = c.createRadialGradient(512, 400, 40, 512, 512, 720);
  g.addColorStop(0, '#4936a8'); g.addColorStop(.55, '#21194f'); g.addColorStop(1, '#0d0b20');
  c.fillStyle = g; c.fillRect(0, 0, 1024, 1024);
  const colors = ['#ff6b8b', '#ffad4d', '#ffe066', '#a6f06e', '#4fe0c0', '#55c8ff', '#a99bff', '#f58cf0'];
  for (let row = 0; row < 2; row++) for (let col = 0; col < 4; col++) {
    const x = 92 + col * 216, y = 690 + row * 142;
    c.save(); c.shadowColor = colors[row * 4 + col]; c.shadowBlur = 35;
    c.fillStyle = colors[row * 4 + col]; c.beginPath(); c.roundRect(x, y, 190, 116, 28); c.fill();
    c.fillStyle = 'rgba(255,255,255,.3)'; c.beginPath(); c.roundRect(x + 12, y + 10, 166, 28, 14); c.fill(); c.restore();
  }
  window.Avatar.drawJester(c, { id: 'lil', avatar: { skin: 'brown', hair: 'twists' }, loadout: { hat: 'hat-classic', headphones: 'phones-classic', shades: 'shades-none', jacket: 'jacket-classic', accessory: 'acc-none' } }, 512, 850, 3.25, .5, .8);
  c.save(); c.translate(790, 650); c.rotate(.3);
  c.shadowColor = '#ffd447'; c.shadowBlur = 25;
  c.fillStyle = '#e9ad27'; c.beginPath(); c.roundRect(-25, 20, 50, 150, 22); c.fill();
  c.fillStyle = '#ffe27a'; c.beginPath(); c.roundRect(-48, -90, 96, 135, 45); c.fill();
  c.shadowBlur = 0; c.strokeStyle = '#b77b12'; c.lineWidth = 7;
  for (let i = 0; i < 4; i++) { c.beginPath(); c.moveTo(-36, -60 + i * 25); c.lineTo(36, -60 + i * 25); c.stroke(); }
  c.restore();
  c.textAlign = 'center'; c.fillStyle = '#fff4b0';
  c.font = 'bold 120px sans-serif'; c.fillText('♪', 145, 310);
  c.fillStyle = '#7ff5ed'; c.font = 'bold 105px sans-serif'; c.fillText('♫', 865, 270);
  c.fillStyle = '#ff9ed8'; c.font = 'bold 85px sans-serif'; c.fillText('♫', 150, 570);
  return canvas.toDataURL('image/png').split(',')[1];
});
await mkdir('assets', { recursive: true });
await mkdir('public', { recursive: true });
await writeFile(resolve('assets/app-icon-1024.png'), Buffer.from(data, 'base64'));
for (const [name, size] of [['icon-512.png', 512], ['icon-192.png', 192], ['apple-touch-icon.png', 180]]) {
  const resized = await page.evaluate(async ({ data, size }) => {
    const img = new Image(); img.src = 'data:image/png;base64,' + data; await img.decode();
    const c = document.createElement('canvas'); c.width = c.height = size;
    c.getContext('2d').drawImage(img, 0, 0, size, size);
    return c.toDataURL('image/png').split(',')[1];
  }, { data, size });
  await writeFile(resolve('public', name), Buffer.from(resized, 'base64'));
}
await copyFile('/workspace/Level29Ent_Website/images/level29-logo.png', 'public/level29-logo.png');
await browser.close();
