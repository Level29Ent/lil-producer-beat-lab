import { createRequire } from 'node:module';
import { preview } from 'vite';
import assert from 'node:assert/strict';
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_PATH || '/tmp/eval-bitb/deps/node_modules/playwright-core');
const server = await preview({ preview: { host: '127.0.0.1', port: 4631, strictPort: true } });
const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox', '--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--autoplay-policy=no-user-gesture-required'] });
const errors = [];
try {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, permissions: ['microphone', 'camera'], acceptDownloads: true });
  const page = await context.newPage();
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('request', r => { if (!/^(http:\/\/127\.0\.0\.1|data:|blob:)/.test(r.url())) errors.push('External request: ' + r.url()); });
  await page.goto('http://127.0.0.1:4631/');
  await page.screenshot({ path: 'preview-town.png' });
  const go = async v => {
    if (['studio','town','friends'].includes(v)) await page.locator(`.quickbar [data-place="${v}"]`).click();
    else {
      const place = { school:'studio', vocal:'stage', video:'stage', locker:'shop', room:'shop', story:'plaza', rhythm:'plaza' }[v];
      await page.locator(`.quickbar [data-place="${place}"]`).click();
      await page.locator(`.subnav [data-view="${v}"]`).click();
    }
  };
  await go('studio');
  await page.locator('[data-act="play"]').click();
  await page.waitForTimeout(500);
  await page.locator('.sequencer').evaluate(el => window.scrollTo(0, el.getBoundingClientRect().top + window.scrollY - 330));
  await page.waitForTimeout(200);
  await page.screenshot({ path: 'preview-studio.png' });
  await page.locator('[data-act="play"]').click();

  await go('school');
  await page.locator('[data-act="lesson"][data-lesson="drums"]').first().click();
  for (let i=0;i<3;i++) await page.locator('[data-act="lesson-help"]').click();
  assert.match(await page.locator('.celebration').innerText(), /Drum Captain/i);

  await go('vocal');
  await page.locator('select[data-input="vocal-bars"]').selectOption('1');
  await page.locator('[data-act="vocal-record"]').click();
  await page.waitForTimeout(3600);
  console.log('vocal:', await page.locator('#vocal-message').innerText());
  if (await page.locator('[data-act="vocal-stop"]').count()) await page.locator('[data-act="vocal-stop"]').click();
  await page.waitForTimeout(300);
  await page.locator('[data-act="vocal-play"]').click();
  await page.waitForTimeout(300);

  for (const act of ['export-beat','export-full']) {
    const [download] = await Promise.all([page.waitForEvent('download'), page.locator(`[data-act="${act}"]`).click()]);
    console.log('download:', download.suggestedFilename());
  }

  await go('video');
  await page.locator('[data-act="camera"]').click();
  await page.waitForTimeout(400);
  console.log('camera:', await page.locator('#main .card p[role="status"]').innerText());
  await page.locator('[data-act="video-audio"][data-audio="vocal"]').click();
  await page.locator('[data-act="video-record"]').click();
  await page.waitForTimeout(4200);
  console.log('video indicator:', await page.locator('#video-indicator').innerText().catch(()=>''));
  await page.screenshot({ path: 'preview-video.png' });
  await page.locator('[data-act="video-stop"]').click();
  await page.waitForSelector('#video-result', {timeout:5000});
  const [vid] = await Promise.all([page.waitForEvent('download'), page.locator('[data-act="video-save"]').click()]);
  console.log('video:', vid.suggestedFilename());

  await go('locker');
  await page.locator('[data-act="character"][data-character="melody"]').click();
  await go('room');
  await go('story');
  await go('rhythm');
  await page.locator('[data-act="rhythm-start"]').click();
  await page.waitForTimeout(500);
  await page.locator('[data-act="rhythm-stop"]').click();

  await go('friends');
  await page.locator('[data-act="jam-create"]').click();
  const code = (await page.locator('.code-display').innerText()).trim();
  const other = await context.newPage();
  await other.goto('http://127.0.0.1:4631/');
  await other.locator('.quickbar [data-place="friends"]').click();
  for (const letter of code) await other.locator(`[data-act="code-letter"][data-letter="${letter}"]`).click();
  await other.locator('[data-act="jam-join"]').click();
  await other.waitForTimeout(300);
  assert.equal(await page.locator('.jam-player').count(), 2);
  console.log('multiplayer tabs connected');

  await page.locator('[data-act="parents"]').click();
  const q = await page.locator('.gate-question').innerText();
  const nums = q.match(/\d+/g).map(Number);
  await page.locator('#gate-answer').fill(String(nums[0]*nums[1]));
  await page.locator('#gate-form button[type="submit"]').click();
  await page.waitForSelector('.parent-zone');
  console.log('parent gate opened');

  await page.locator('[data-act="parent-close"]').click();
  for (const v of ['town','studio','school','vocal','video','locker','room','story','rhythm','friends']) {
    await go(v);
    const overflow = await page.evaluate(() => ({ scroll: document.documentElement.scrollWidth, width: document.documentElement.clientWidth }));
    assert.ok(overflow.scroll <= overflow.width, v + ' horizontal overflow: ' + JSON.stringify(overflow));
  }
  await go('locker');
  await page.screenshot({path:'/tmp/lil-locker.png',fullPage:true});
  await go('vocal');
  await page.screenshot({path:'/tmp/lil-vocal.png'});
  console.log('errors:', errors);
  if(errors.length) process.exitCode=1;
} finally {
  await browser.close();
  await new Promise(r => server.httpServer.close(r));
}
