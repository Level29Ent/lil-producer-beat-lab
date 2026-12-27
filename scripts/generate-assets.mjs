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
  const ink = '#30251d';
  const rr = (x,y,w,h,r,fill,stroke=8) => {
    c.beginPath(); c.roundRect(x,y,w,h,r); c.fillStyle=fill; c.fill();
    if(stroke){c.strokeStyle=ink;c.lineWidth=stroke;c.lineJoin='round';c.stroke();}
  };
  c.fillStyle='#d9a85d';c.fillRect(0,0,1024,1024);
  // Painted warm studio backdrop with sunburst.
  c.fillStyle='#e8c17a';
  for(let i=0;i<16;i++){
    const a=i*Math.PI/8, b=a+Math.PI/16;
    c.beginPath();c.moveTo(512,480);c.lineTo(512+Math.cos(a)*1000,480+Math.sin(a)*1000);
    c.lineTo(512+Math.cos(b)*1000,480+Math.sin(b)*1000);c.closePath();c.fill();
  }
  // Walnut cabinet.
  rr(45,65,934,900,55,'#805333',12);
  c.save();c.beginPath();c.roundRect(50,70,924,890,50);c.clip();
  for(let i=0;i<65;i++){
    const x=50+i*15;
    c.beginPath();c.moveTo(x,65);
    c.bezierCurveTo(x+18,300,x-15,650,x+10,970);
    c.strokeStyle=i%2?'rgba(55,32,20,.25)':'rgba(210,150,90,.25)';c.lineWidth=3+i%4;c.stroke();
  }
  c.restore();
  rr(112,112,800,805,30,'#3f7770',10);
  c.fillStyle='rgba(255,240,190,.12)';
  for(let i=0;i<40;i++)c.fillRect(125,125+i*19,774,3);

  window.Avatar.drawJester(c, { id: 'lil', avatar: { skin: 'brown', hair: 'twists' }, loadout: { hat: 'hat-classic', headphones: 'phones-classic', shades: 'shades-none', jacket: 'jacket-classic', accessory: 'acc-none' } }, 512, 850, 3.05, .5, .8);

  // Foreground drum machine.
  rr(65,665,894,300,35,'#6e452d',12);
  rr(125,690,774,250,20,'#494a43',8);
  const colors=['#df7650','#e9bd55','#e8d8b0','#8eae69','#d9a064','#df7650','#8eae69','#e9bd55'];
  for(let row=0;row<2;row++)for(let col=0;col<4;col++){
    const x=158+col*181,y=715+row*108;
    rr(x-5,y-5,166,99,13,'#292822',0);
    rr(x+3,y+2,150,83,10,colors[row*4+col],4);
    c.fillStyle='rgba(255,255,255,.35)';c.fillRect(x+15,y+12,125,7);
    c.beginPath();c.arc(x+137,y+68,5,0,Math.PI*2);c.fillStyle='#fff0bb';c.fill();
  }
  for(const [x,y] of [[140,704],[884,704],[140,926],[884,926]]){
    c.beginPath();c.arc(x,y,7,0,Math.PI*2);c.fillStyle='#d8c6a0';c.fill();
  }
  // Brass microphone.
  c.save();c.translate(820,555);c.rotate(.28);
  rr(-24,15,48,145,20,'#9b6b32',8);
  rr(-48,-91,96,132,43,'#e5bd68',8);
  c.strokeStyle='#80552c';c.lineWidth=6;
  for(let i=0;i<4;i++){c.beginPath();c.moveTo(-34,-62+i*25);c.lineTo(34,-62+i*25);c.stroke();}
  c.restore();

  c.textAlign='center';c.lineJoin='round';
  for(const [t,x,y,size] of [['♪',205,350,135],['♫',810,300,125]]){
    c.font='bold '+size+'px sans-serif';c.strokeStyle=ink;c.lineWidth=12;c.strokeText(t,x,y);
    c.fillStyle='#fff0c7';c.fillText(t,x,y);
  }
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
