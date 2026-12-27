import { BUILDINGS, CRATES, WORLD, type Building } from './beatTown.ts';

type C = CanvasRenderingContext2D;
const INK = '#49372a';
function box(c: C, x: number, y: number, w: number, h: number, fill: string, r = 0, stroke = true) {
  c.beginPath(); c.roundRect(x, y, w, h, r); c.fillStyle = fill; c.fill();
  if (stroke) { c.strokeStyle = INK; c.lineWidth = 3; c.lineJoin = 'round'; c.stroke(); }
}
function oval(c: C, x: number, y: number, rx: number, ry: number, fill: string, stroke = false) {
  c.beginPath(); c.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2); c.fillStyle = fill; c.fill();
  if (stroke) { c.strokeStyle = INK; c.lineWidth = 2.5; c.stroke(); }
}
function path(c: C, pts: number[], fill: string, stroke = true) {
  c.beginPath(); c.moveTo(pts[0], pts[1]);
  for (let i = 2; i < pts.length; i += 2) c.lineTo(pts[i], pts[i + 1]);
  c.closePath(); c.fillStyle = fill; c.fill();
  if (stroke) { c.strokeStyle = INK; c.lineWidth = 3; c.lineJoin = 'round'; c.stroke(); }
}
function stroke(c: C, pts: number[], color = INK, width = 2) {
  c.beginPath(); c.moveTo(pts[0], pts[1]);
  for (let i = 2; i < pts.length; i += 2) c.lineTo(pts[i], pts[i + 1]);
  c.strokeStyle = color; c.lineWidth = width; c.lineCap = 'round'; c.stroke();
}
function text(c: C, t: string, x: number, y: number, size: number, color = '#fff3d5', max = 1000) {
  c.font = `900 ${size}px "Trebuchet MS", "Arial Rounded MT Bold", sans-serif`;
  c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = color; c.fillText(t, x, y, max);
}
let seed = 17;
function rnd() { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; }

function tree(c: C, x: number, y: number, s = 1) {
  c.save(); c.translate(x, y); c.scale(s, s);
  oval(c, 8, 33, 43, 13, 'rgba(65,62,35,.25)');
  path(c, [-9, 32, -6, -5, 7, -5, 12, 32], '#91643e');
  stroke(c, [2, 28, 1, 0], '#c18b53', 3);
  const blobs = [[-24, -5, 25], [22, -8, 27], [0, -27, 32], [-12, 8, 25], [17, 10, 25], [0, -3, 30]];
  for (const [a, b, r] of blobs) oval(c, a, b, r, r * .9, '#3f7547', true);
  for (const [a, b, r] of blobs) oval(c, a - 3, b - 4, r * .78, r * .7, '#5c9550');
  for (const [a, b, r] of blobs.slice(0, 3)) oval(c, a - 7, b - 9, r * .5, r * .4, '#86b85c');
  for (let i = 0; i < 12; i++) {
    const a = rnd() * 6.28, d = rnd() * 30;
    stroke(c, [Math.cos(a) * d, Math.sin(a) * d - 8, Math.cos(a) * d + 5, Math.sin(a) * d - 10], '#a5c96c', 2);
  }
  c.restore();
}

function windowPane(c: C, x: number, y: number, w: number, h: number, frame = '#f3dfb3') {
  box(c, x - 5, y - 5, w + 10, h + 10, frame, 3);
  const g = c.createLinearGradient(x, y, x, y + h);
  g.addColorStop(0, '#ffe9a3'); g.addColorStop(1, '#efb95e');
  c.fillStyle = g; c.fillRect(x, y, w, h);
  c.strokeStyle = INK; c.lineWidth = 2; c.strokeRect(x, y, w, h);
  stroke(c, [x + w / 2, y, x + w / 2, y + h], frame, 4);
  stroke(c, [x, y + h / 2, x + w, y + h / 2], frame, 4);
  stroke(c, [x + 5, y + h * .35, x + w * .3, y + 5], '#fff6d5', 3);
  box(c, x - 8, y + h + 3, w + 16, 7, frame, 2);
}
function door(c: C, x: number, bottom: number, color: string, double = false) {
  box(c, x - 30, bottom - 65, 60, 65, '#f0ddb2', 5);
  c.beginPath(); c.moveTo(x - 23, bottom); c.lineTo(x - 23, bottom - 45);
  c.quadraticCurveTo(x, bottom - 70, x + 23, bottom - 45); c.lineTo(x + 23, bottom); c.closePath();
  c.fillStyle = color; c.fill(); c.strokeStyle = INK; c.lineWidth = 2.5; c.stroke();
  if (double) stroke(c, [x, bottom - 56, x, bottom], INK, 2);
  oval(c, x + 13, bottom - 27, 3, 3, '#f5d27e');
  box(c, x - 36, bottom, 72, 8, '#d8c5a0', 2);
}
function roof(c: C, x: number, y: number, w: number, h: number, color: string, dark: string) {
  path(c, [x - 15, y + h, x + 12, y, x + w - 12, y, x + w + 15, y + h], color);
  for (let row = 1; row < 4; row++) {
    const yy = y + row * h / 4;
    stroke(c, [x - 10 + (3 - row) * 5, yy, x + w + 10 - (3 - row) * 5, yy], dark, 2);
    for (let xx = x + (row % 2) * 12; xx < x + w; xx += 25) stroke(c, [xx, yy, xx - 2, yy + h / 4], dark, 1.5);
  }
}

function building(c: C, b: Building) {
  const { x, y, w, h } = b;
  const bottom = y + h;
  oval(c, x + w / 2 + 12, bottom + 5, w / 2 + 25, 17, 'rgba(65,55,35,.28)');
  if (b.id === 'studio') {
    box(c, x + w - 48, y - 25, 25, 48, '#8e5139', 2);
    box(c, x, y + 12, w, h - 12, '#b96343', 2);
    c.save(); c.beginPath(); c.rect(x + 2, y + 14, w - 4, h - 16); c.clip();
    for (let row = 0; row < 12; row++) {
      const yy = y + 16 + row * 13;
      stroke(c, [x, yy, x + w, yy], '#8d4935', 1.5);
      for (let xx = x + (row % 2) * 15; xx < x + w; xx += 30) {
        stroke(c, [xx, yy, xx, yy + 13], '#8d4935', 1.5);
        if ((row + xx) % 4 < 1) { c.fillStyle = '#cc7950'; c.fillRect(xx + 2, yy + 2, 25, 9); }
      }
    }
    c.restore();
    roof(c, x, y - 15, w, 43, '#426b68', '#315650');
    box(c, x + 28, y + 34, w - 56, 27, '#f4e3b8', 4);
    text(c, 'HOME STUDIO', x + w / 2, y + 48, 19, '#593c2b');
    windowPane(c, x + 17, y + 82, 48, 43);
    windowPane(c, x + w - 65, y + 82, 48, 43);
    // Tiny studio equipment silhouettes inside the glowing windows.
    stroke(c, [x + 23, y + 116, x + 60, y + 116], '#8b5b36', 3);
    door(c, x + w / 2, bottom, '#3f7770');
    for (const xx of [x + 16, x + w - 66]) {
      box(c, xx, y + 134, 50, 12, '#765037', 2);
      for (let i = 0; i < 5; i++) oval(c, xx + 5 + i * 10, y + 132, 5, 5, i % 2 ? '#f0c65b' : '#e77e59', true);
    }
  } else if (b.id === 'stage') {
    box(c, x, y + 5, w, h - 5, '#d9b77d', 2);
    for (let i = 0; i < 6; i++) {
      const xx = x + 8 + i * (w - 16) / 5;
      box(c, xx, y + 35, 13, h - 35, '#f0d9a6', 1);
    }
    path(c, [x - 8, y + 30, x + w / 2, y - 25, x + w + 8, y + 30], '#a94738');
    path(c, [x + 18, y + 23, x + w / 2, y - 12, x + w - 18, y + 23], '#d5a04e');
    text(c, '★', x + w / 2, y + 10, 24, '#fff0bd');
    box(c, x - 12, y + 37, w + 24, 48, '#a83f32', 4);
    box(c, x - 3, y + 45, w + 6, 32, '#fff0c4', 2);
    text(c, 'LEVEL 29  •  RECORDING & VIDEO', x + w / 2, y + 61, 16, '#71392c', w - 12);
    for (let i = 0; i < 13; i++) {
      oval(c, x - 3 + i * (w + 6) / 12, y + 40, 3.5, 3.5, '#ffe38b');
      oval(c, x - 3 + i * (w + 6) / 12, y + 82, 3.5, 3.5, '#ffe38b');
    }
    for (const xx of [x + 32, x + w - 85]) {
      box(c, xx, y + 98, 53, 60, '#3d7774', 2);
      text(c, xx < x + w / 2 ? '♫' : '★', xx + 26, y + 128, 30, '#ffe6a0');
    }
    door(c, x + w / 2, bottom, '#8e3e32', true);
    // Red curtains.
    for (const side of [-1, 1]) {
      const xx = x + w / 2 + side * 36;
      path(c, [xx - 10, y + 96, xx + 10, y + 96, xx + side * 5, bottom - 4, xx - side * 12, bottom - 4], '#b84b3b');
    }
  } else if (b.id === 'shop') {
    box(c, x, y, w, h, '#e6c58b', 3);
    c.fillStyle = '#d2ad70';
    for (let yy = y + 12; yy < bottom; yy += 18) c.fillRect(x + 3, yy, w - 6, 2);
    box(c, x + 12, y - 12, w - 24, 34, '#3e7770', 5);
    text(c, 'JESTER DRIP SHOP', x + w / 2, y + 5, 18, '#fff0c7', w - 40);
    const stripes = 10;
    for (let i = 0; i < stripes; i++) {
      const xx = x - 10 + i * (w + 20) / stripes;
      const sw = (w + 20) / stripes;
      const col = i % 2 ? '#fff0cb' : '#c95e42';
      path(c, [xx + 3, y + 25, xx + sw + 3, y + 25, xx + sw, y + 61, xx, y + 61], col, false);
      c.beginPath(); c.arc(xx + sw / 2, y + 60, sw / 2, 0, Math.PI); c.fillStyle = col; c.fill();
    }
    stroke(c, [x - 7, y + 25, x + w + 13, y + 25], INK, 3);
    stroke(c, [x - 10, y + 61, x + w + 10, y + 61], INK, 2);
    for (const xx of [x + 12, x + w - 76]) {
      box(c, xx, y + 80, 64, 57, '#f8dfa4', 3);
      // Display a little cap and headphones.
      path(c, [xx + 10, y + 111, xx + 17, y + 91, xx + 32, y + 101, xx + 47, y + 91, xx + 54, y + 111], '#c95e42');
      c.beginPath(); c.arc(xx + 32, y + 119, 13, Math.PI, 0); c.strokeStyle = '#3e5d62'; c.lineWidth = 5; c.stroke();
      box(c, xx + 16, y + 117, 6, 13, '#3e5d62', 2);
      box(c, xx + 42, y + 117, 6, 13, '#3e5d62', 2);
    }
    door(c, x + w / 2, bottom, '#b65a3e');
  } else {
    // Painted court in front of a small stadium.
    box(c, x, y + 5, w, h - 5, '#c77b4e', 12);
    c.beginPath(); c.ellipse(x + w / 2, y + 43, w / 2 + 8, 55, 0, Math.PI, Math.PI * 2);
    c.lineTo(x + w + 8, y + 55); c.lineTo(x - 8, y + 55); c.closePath();
    c.fillStyle = '#e8d5a8'; c.fill(); c.strokeStyle = INK; c.lineWidth = 3; c.stroke();
    for (let row = 0; row < 3; row++) {
      for (let i = 0; i < 15; i++) {
        const xx = x + 12 + i * 16.5;
        const yy = y + 8 + row * 15 + Math.abs(i - 7) * 1.5;
        box(c, xx, yy, 11, 9, ['#b94e3d', '#3f7d78', '#e0ae48'][(i + row) % 3], 2, false);
      }
    }
    box(c, x + 8, y + 57, w - 16, 30, '#3f7770', 3);
    text(c, 'BLOCK PARTY STADIUM', x + w / 2, y + 72, 18, '#fff0c7', w - 30);
    for (let i = 0; i < 5; i++) {
      const xx = x + 14 + i * 49;
      c.beginPath(); c.moveTo(xx, bottom); c.lineTo(xx, y + 116);
      c.quadraticCurveTo(xx + 18, y + 91, xx + 36, y + 116); c.lineTo(xx + 36, bottom); c.closePath();
      c.fillStyle = '#76513b'; c.fill(); c.strokeStyle = INK; c.lineWidth = 2; c.stroke();
    }
    door(c, x + w / 2, bottom, '#d6a54f', true);
    for (const xx of [x + 5, x + w - 5]) {
      stroke(c, [xx, y + 10, xx, y - 35], INK, 3);
      path(c, [xx, y - 35, xx + (xx < x + w / 2 ? 30 : -30), y - 26, xx, y - 17], '#e0ae48');
    }
  }
  // Door mat.
  box(c, b.door.x - 22, b.door.y - 9, 44, 18, '#b98c54', 4);
  text(c, '★', b.door.x, b.door.y, 14, '#fff0c7');
}

let cached: HTMLCanvasElement | null = null;
function paint(): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = WORLD.width; canvas.height = WORLD.height;
  const c = canvas.getContext('2d')!;
  seed = 17;
  c.fillStyle = '#91ad60'; c.fillRect(0, 0, WORLD.width, WORLD.height);
  for (let i = 0; i < 1800; i++) {
    const x = rnd() * WORLD.width, y = rnd() * WORLD.height;
    c.fillStyle = ['#9db86a', '#829f54', '#a8bf72', '#78984e'][i % 4];
    c.fillRect(x, y, 3 + rnd() * 12, 2 + rnd() * 5);
  }
  // Park and flower beds.
  oval(c, 465, 112, 155, 105, '#7fa653');
  for (let i = 0; i < 100; i++) {
    const x = rnd() * 1000, y = rnd() * 720;
    stroke(c, [x - 3, y, x, y - 5, x + 3, y], '#668d45', 1.8);
  }

  // Cobblestone streets with darker edges.
  const streets = () => {
    c.beginPath();
    c.roundRect(0, 298, 1000, 128, 0);
    c.rect(438, 0, 128, 720);
    c.roundRect(125, 242, 755, 190, 45);
  };
  streets(); c.fillStyle = '#c7ad7d'; c.fill();
  c.strokeStyle = '#a68d60'; c.lineWidth = 5; c.stroke();
  c.fillStyle = '#e8d3a5';
  c.fillRect(0, 305, 1000, 114);
  c.fillRect(445, 0, 114, 720);
  c.beginPath(); c.roundRect(132, 249, 741, 176, 40); c.fill();
  c.save(); streets(); c.clip();
  for (let row = 0; row < 36; row++) for (let col = 0; col < 34; col++) {
    const x = col * 32 + (row % 2) * 16, y = row * 21;
    c.fillStyle = rnd() > .5 ? 'rgba(255,244,211,.35)' : 'rgba(160,130,85,.12)';
    c.beginPath(); c.roundRect(x, y, 27, 16, 5); c.fill();
  }
  c.restore();

  // Painted plaza court.
  box(c, 650, 300, 300, 100, '#c77d55', 4);
  c.strokeStyle = '#f7e6bd'; c.lineWidth = 3;
  c.strokeRect(660, 307, 280, 86);
  c.beginPath(); c.ellipse(800, 350, 28, 28, 0, 0, Math.PI * 2); c.stroke();
  stroke(c, [800, 307, 800, 322], '#f7e6bd', 3);
  stroke(c, [800, 378, 800, 393], '#f7e6bd', 3);
  c.beginPath(); c.arc(660, 350, 42, -Math.PI / 2, Math.PI / 2); c.stroke();
  c.beginPath(); c.arc(940, 350, 42, Math.PI / 2, Math.PI * 1.5); c.stroke();

  // Skate spot.
  box(c, 525, 548, 145, 137, '#c4bba4', 10);
  path(c, [540, 670, 555, 666, 590, 650, 620, 610, 625, 585, 655, 585, 655, 670], '#d9a15c');
  path(c, [625, 585, 655, 585, 655, 670, 642, 670], '#a66f40');
  stroke(c, [620, 584, 658, 584], '#6e6557', 5);
  for (let i = 0; i < 4; i++) stroke(c, [548 + i * 25, 665, 555 + i * 25, 652 - i * 12], '#efc080', 2);

  // Record alley.
  box(c, 310, 596, 110, 103, '#b98d65', 5);
  for (let i = 0; i < 3; i++) {
    oval(c, 333 + i * 30, 675 - i * 4, 14, 14, '#39342d', true);
    oval(c, 333 + i * 30, 675 - i * 4, 5, 5, ['#d6a64f', '#c96548', '#6e9b83'][i]);
  }
  box(c, 320, 606, 90, 30, '#76513a', 3);
  text(c, 'RECORDS', 365, 621, 14);

  // Fountain.
  oval(c, 506, 369, 78, 66, 'rgba(65,55,35,.25)');
  oval(c, 500, 360, 72, 62, '#d5c6a3', true);
  oval(c, 500, 357, 57, 47, '#5eaaa0', true);
  c.strokeStyle = '#a5d4bd'; c.lineWidth = 3;
  for (let i = 0; i < 3; i++) { c.beginPath(); c.ellipse(500, 357, 18 + i * 12, 12 + i * 9, 0, .2 + i, 2.2 + i); c.stroke(); }
  box(c, 490, 326, 20, 35, '#e5d7b5', 4);
  oval(c, 500, 328, 25, 10, '#e5d7b5', true);
  stroke(c, [500, 326, 500, 303], '#c8edda', 5);
  stroke(c, [500, 305, 482, 326], '#c8edda', 3);
  stroke(c, [500, 305, 518, 326], '#c8edda', 3);

  // Benches and flowers.
  for (const [x, y] of [[300, 205], [610, 205], [75, 665], [920, 665]]) {
    oval(c, x + 3, y + 17, 32, 8, 'rgba(65,55,35,.22)');
    box(c, x - 28, y - 10, 56, 10, '#9b693e', 2);
    box(c, x - 30, y + 2, 60, 9, '#bd8750', 2);
    stroke(c, [x - 21, y + 10, x - 21, y + 19], INK, 4);
    stroke(c, [x + 21, y + 10, x + 21, y + 19], INK, 4);
  }
  for (let i = 0; i < 65; i++) {
    const x = rnd() * 1000, y = rnd() * 720;
    if ((y > 235 && y < 440) || (x > 425 && x < 580)) continue;
    if (BUILDINGS.some(b => x > b.x - 15 && x < b.x + b.w + 15 && y > b.y - 30 && y < b.y + b.h + 15)) continue;
    const col = ['#f4dfaa', '#d96e4c', '#efc45d', '#f0eee0'][i % 4];
    for (let j = 0; j < 4; j++) oval(c, x + Math.cos(j * 1.57) * 3, y + Math.sin(j * 1.57) * 3, 2.5, 2.5, col);
    oval(c, x, y, 1.8, 1.8, '#8c6334');
  }

  for (const b of BUILDINGS) building(c, b);
  [[350, 80, 1], [390, 175, .8], [555, 65, .9], [580, 180, .8], [35, 45, .8], [970, 40, .8], [40, 680, .8], [960, 680, .8], [300, 520, .9]].forEach(([x, y, s]) => tree(c, x, y, s));

  // Park sign.
  stroke(c, [465, 20, 465, 48], INK, 5);
  box(c, 430, 15, 70, 25, '#8b603c', 3);
  text(c, 'PARK', 465, 28, 15);
  text(c, 'SKATE SPOT', 597, 704, 16, '#49372a');
  text(c, 'RECORD ALLEY', 365, 580, 16, '#49372a');

  // Bunting across the upper street.
  c.beginPath(); c.moveTo(285, 235); c.quadraticCurveTo(470, 270, 650, 235);
  c.strokeStyle = INK; c.lineWidth = 2; c.stroke();
  for (let i = 0; i < 12; i++) {
    const t = (i + .5) / 12;
    const x = 285 + 365 * t;
    const y = 235 + 70 * t * (1 - t);
    path(c, [x - 9, y, x + 9, y, x, y + 18], ['#c95e42', '#e6bd59', '#3f7770', '#f3e4bd'][i % 4], false);
  }
  return canvas;
}

export function drawTownBackground(c: C): void {
  if (!cached) cached = paint();
  c.drawImage(cached, 0, 0);
}

export function drawTownCrates(c: C, collected: string[], time: number): void {
  for (const cr of CRATES) {
    if (collected.includes(cr.id)) continue;
    const x = cr.x, y = cr.y;
    oval(c, x + 3, y + 17, 25, 8, 'rgba(65,55,35,.3)');
    path(c, [x - 19, y - 12, x - 10, y - 23, x + 25, y - 23, x + 17, y - 12], '#d6a568');
    path(c, [x + 17, y - 12, x + 25, y - 23, x + 25, y + 6, x + 17, y + 17], '#8c5e35');
    box(c, x - 19, y - 12, 36, 29, '#b98348', 1);
    stroke(c, [x - 17, y - 2, x + 15, y - 2], '#8c5e35', 1.5);
    stroke(c, [x - 17, y + 8, x + 15, y + 8], '#8c5e35', 1.5);
    stroke(c, [x - 16, y + 14, x + 14, y - 9], '#d6a568', 4);
    text(c, '♪', x, y + 2, 21, '#fff0c7');
    const sparkle = .5 + .5 * Math.sin(time * 3 + x);
    c.globalAlpha = sparkle;
    text(c, '✦', x + 22, y - 29, 13, '#fff6cc');
    c.globalAlpha = 1;
  }
}
