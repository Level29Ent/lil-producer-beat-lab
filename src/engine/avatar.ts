import { CHARACTERS } from './characters.ts';
import { DEFAULT_LOADOUT, SKIN_TONES, type Avatar, type CharacterId, type Loadout, type ProgressStore } from './studioRoom.ts';

export interface Look { id: CharacterId; avatar: Avatar; loadout: Loadout; }
export function playerLook(p: ProgressStore): Look {
  return { id: p.data.selectedCharacter, avatar: { ...p.avatarFor() }, loadout: { ...p.data.loadout } };
}
export function crewLook(p: ProgressStore, id: CharacterId): Look {
  if (id === p.data.selectedCharacter) return playerLook(p);
  return { id, avatar: { ...p.avatarFor(id) }, loadout: { ...DEFAULT_LOADOUT } };
}

const INK = '#2b211c';
function ink(c: CanvasRenderingContext2D, width = 2.6) {
  c.strokeStyle = INK; c.lineWidth = width; c.lineJoin = 'round'; c.lineCap = 'round'; c.stroke();
}
function shade(hex: string, amount: number): string {
  if (!/^#[0-9a-f]{6}$/i.test(hex)) return hex;
  const n = parseInt(hex.slice(1), 16);
  return '#' + [16, 8, 0].map(shift => {
    const v = (n >> shift) & 255;
    return Math.round(amount < 0 ? v * (1 + amount) : v + (255 - v) * amount).toString(16).padStart(2, '0');
  }).join('');
}
function ellipse(c: CanvasRenderingContext2D, x: number, y: number, rx: number, ry: number, fill: string, rot = 0) {
  c.beginPath(); c.ellipse(x, y, rx, ry, rot, 0, Math.PI * 2); c.fillStyle = fill; c.fill(); ink(c);
  if (!fill.startsWith('rgba') && rx > 4) ink(c, 2.4);
}
function rect(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number, fill: string) {
  c.beginPath(); c.roundRect(x, y, w, h, r); c.fillStyle = fill; c.fill(); ink(c);
  if (!fill.startsWith('rgba')) ink(c, 2.4);
}
function line(c: CanvasRenderingContext2D, pts: number[], color: string, width: number) {
  c.beginPath(); c.moveTo(pts[0], pts[1]);
  for (let i = 2; i < pts.length; i += 2) c.lineTo(pts[i], pts[i + 1]);
  c.strokeStyle = color; c.lineWidth = width; c.lineCap = 'round'; c.lineJoin = 'round'; c.stroke();
}
function star(c: CanvasRenderingContext2D, x: number, y: number, r: number, fill: string) {
  c.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + i * Math.PI / 5;
    const rr = i % 2 ? r * .48 : r;
    c.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
  }
  c.closePath(); c.fillStyle = fill; c.fill(); ink(c);
}

export interface DancePose { x: number; y: number; rotate: number; leftArm: number; rightArm: number; squash: number; }
export function dancePose(id: CharacterId, beat: number, energy = 1): DancePose {
  const ph = beat * Math.PI;
  const bounce = Math.abs(Math.sin(ph));
  switch (CHARACTERS[id].dance) {
    case 'sway': return { x: Math.sin(ph) * 12 * energy, y: -bounce * 5 * energy, rotate: Math.sin(ph) * .12 * energy, leftArm: -.5 - Math.sin(ph) * .5 * energy, rightArm: .5 - Math.sin(ph) * .5 * energy, squash: 1 };
    case 'jump': return { x: 0, y: -bounce * 22 * energy, rotate: Math.sin(ph * .5) * .08 * energy, leftArm: -1.1 - bounce * .5 * energy, rightArm: 1.1 + bounce * .5 * energy, squash: 1 + Math.cos(ph * 2) * .025 * energy };
    case 'robot': {
      const q = Math.floor(beat * 2) % 2 === 0 ? 1 : -1;
      return { x: q * 6 * energy, y: -bounce * 4 * energy, rotate: q * .06 * energy, leftArm: q > 0 ? -1.5 * energy : -.3, rightArm: q > 0 ? .3 : 1.5 * energy, squash: 1 };
    }
    case 'wiggle': return { x: Math.sin(ph * 2) * 8 * energy, y: -bounce * 9 * energy, rotate: Math.sin(ph * 2) * .15 * energy, leftArm: -.7 + Math.sin(ph * 2) * .7 * energy, rightArm: .7 + Math.sin(ph * 2) * .7 * energy, squash: 1 };
    default: return { x: Math.sin(ph * .5) * 5 * energy, y: -bounce * 13 * energy, rotate: Math.sin(ph) * .07 * energy, leftArm: -.6 - bounce * .6 * energy, rightArm: .6 + Math.cos(ph) * .4 * energy, squash: 1 + Math.cos(ph * 2) * .035 * energy };
  }
}

/** Shared renderer. Draws into a 200 × 240 coordinate space, with feet at the bottom. */
export function drawJester(c: CanvasRenderingContext2D, look: Look, x: number, y: number, scale = 1, beat = 0, energy = 0): void {
  const ch = CHARACTERS[look.id];
  const skin = SKIN_TONES.find(s => s.id === look.avatar.skin) ?? SKIN_TONES[1];
  const hair = ch.hairColor;
  const L = look.loadout;
  const basePose = dancePose(look.id, beat, energy);
  const portrait = energy === 0;
  const pose: DancePose = portrait ? {
    ...basePose,
    rotate: look.id === 'melody' ? -.045 : look.id === 'jingles' ? .045 : -.025,
    leftArm: look.id === 'jingles' || look.id === 'crunch' ? -1.65 : -.85,
    rightArm: look.id === 'melody' ? 1.65 : look.id === 'synth' ? 1.25 : 1.8,
  } : basePose;
  c.save();
  c.translate(x, y);
  c.scale(scale, scale);
  ellipse(c, 0, -3, 48, 8, 'rgba(0,0,0,.25)');
  c.translate(pose.x, pose.y);
  c.rotate(pose.rotate);
  c.scale(1, pose.squash);
  c.translate(-100, -236);

  // Back hair
  const hs = look.avatar.hair;
  if (hs === 'puffs') {
    ellipse(c, 43, 77, 30, 30, hair); ellipse(c, 157, 77, 30, 30, hair);
    ellipse(c, 48, 76, 9, 12, ch.color); ellipse(c, 152, 76, 9, 12, ch.color);
  } else if (hs === 'twists') {
    for (let i = 0; i < 4; i++) {
      rect(c, 43 + i * 3, 83, 13, 67 - i * 4, 7, hair);
      rect(c, 144 - i * 3, 83, 13, 67 - i * 4, 7, hair);
    }
  } else if (hs === 'bob') {
    c.beginPath(); c.moveTo(48, 90);
    c.bezierCurveTo(30, 125, 43, 157, 65, 153);
    c.lineTo(137, 153); c.bezierCurveTo(166, 153, 168, 117, 151, 85);
    c.closePath(); c.fillStyle = hair; c.fill(); ink(c);
  } else if (hs === 'bangs') {
    rect(c, 46, 65, 108, 91, 30, hair);
  }

  // Legs and shoes
  c.beginPath(); c.moveTo(75, 192); c.lineTo(98, 194); c.lineTo(94, 222); c.lineTo(72, 222); c.closePath();
  c.fillStyle = '#36566b'; c.fill(); ink(c);
  c.beginPath(); c.moveTo(103, 194); c.lineTo(126, 192); c.lineTo(132, 221); c.lineTo(110, 223); c.closePath();
  c.fillStyle = '#36566b'; c.fill(); ink(c);
  line(c, [73, 216, 94, 216], '#6f91a0', 3);
  line(c, [111, 217, 132, 215], '#6f91a0', 3);
  ellipse(c, 82, 226, 18, 9, '#fff8ed');
  ellipse(c, 119, 226, 18, 9, '#fff8ed');
  line(c, [69, 228, 96, 228], ch.color, 4);
  line(c, [106, 228, 133, 228], ch.color, 4);

  const jacket = L.jacket === 'jacket-varsity' ? '#4935a8' : L.jacket === 'jacket-gold' ? '#f5c542' :
    L.jacket === 'jacket-neon' ? '#243c83' : ch.color;
  const sleeve = L.jacket === 'jacket-varsity' ? '#fff2d6' : jacket;

  // Arms
  for (const side of [-1, 1]) {
    c.save();
    c.translate(100 + side * 27, 157);
    c.rotate(side < 0 ? pose.leftArm : pose.rightArm);
    c.beginPath(); c.moveTo(0, 0); c.quadraticCurveTo(side * 3, 19, side * 9, 30);
    c.strokeStyle = INK; c.lineWidth = 24; c.lineCap = 'round'; c.stroke();
    line(c, [0, 0, side * 9, 30], sleeve, 18);
    line(c, [side * 3, 5, side * 12, 27], shade(sleeve, -.22), 5);
    line(c, [side * 1, 29, side * 16, 27], shade(sleeve, .25), 4);
    ellipse(c, side * 11, 39, 10, 10, skin.color);
    if (side > 0 && L.accessory === 'acc-mic') {
      line(c, [11, 43, 17, 19], '#55516d', 7);
      ellipse(c, 19, 12, 10, 12, '#d9dce8');
      line(c, [11, 12, 27, 12], '#77758e', 2);
    }
    c.restore();
  }

  // Body
  rect(c, 91, 132, 19, 22, 6, skin.shade);
  c.beginPath();
  c.moveTo(77, 145); c.quadraticCurveTo(100, 139, 124, 145);
  c.quadraticCurveTo(136, 151, 134, 174); c.lineTo(132, 201);
  c.quadraticCurveTo(100, 207, 69, 201); c.lineTo(67, 163);
  c.quadraticCurveTo(67, 149, 77, 145); c.closePath();
  c.fillStyle = jacket; c.fill();
  c.save(); c.clip();
  c.fillStyle = shade(jacket, -.23); c.fillRect(117, 140, 22, 70);
  c.fillStyle = shade(jacket, .2); c.fillRect(70, 151, 10, 40);
  c.restore(); ink(c);
  line(c, [71, 197, 130, 197], shade(jacket, -.3), 3);
  if (L.jacket === 'jacket-varsity') {
    line(c, [100, 150, 100, 199], '#fff2d6', 3);
    line(c, [73, 197, 128, 197], '#ffd447', 5);
    c.fillStyle = '#fff'; c.font = 'bold 17px sans-serif'; c.textAlign = 'center'; c.fillText('29', 116, 180);
  } else if (L.jacket === 'jacket-neon') {
    line(c, [76, 153, 76, 195], '#35f2ff', 5);
    line(c, [125, 153, 125, 195], '#ff55d8', 5);
    line(c, [100, 148, 100, 200], '#e8faff', 3);
  } else {
    c.beginPath(); c.arc(100, 148, 17, 0, Math.PI); c.strokeStyle = L.jacket === 'jacket-gold' ? '#ffe99a' : ch.secondary; c.lineWidth = 5; c.stroke();
    rect(c, 84, 181, 33, 13, 6, 'rgba(255,255,255,.22)');
    star(c, 100, 174, 8, L.jacket === 'jacket-gold' ? '#fff7cf' : ch.secondary);
  }
  if (L.accessory === 'acc-pendant' || L.accessory === 'acc-diamond') {
    c.beginPath(); c.moveTo(84, 147); c.quadraticCurveTo(100, 174, 117, 147);
    c.strokeStyle = L.accessory === 'acc-diamond' ? '#bff8ff' : '#ffd84d'; c.lineWidth = 3.5; c.stroke();
    if (L.accessory === 'acc-pendant') {
      rect(c, 96, 162, 9, 13, 4, '#ffe066');
      line(c, [100, 175, 100, 181], '#ffe066', 3);
    } else {
      c.beginPath(); c.moveTo(100, 159); c.lineTo(110, 168); c.lineTo(100, 181); c.lineTo(90, 168); c.closePath();
      c.fillStyle = '#d8fbff'; c.fill(); ink(c); c.strokeStyle = '#7de7ff'; c.lineWidth = 2; c.stroke();
    }
  }

  // Ears and face
  ellipse(c, 51, 108, 10, 13, skin.shade);
  ellipse(c, 149, 108, 10, 13, skin.shade);
  c.beginPath();
  c.moveTo(51, 102);
  c.bezierCurveTo(49, 62, 145, 55, 150, 100);
  c.bezierCurveTo(153, 128, 132, 150, 101, 151);
  c.bezierCurveTo(70, 151, 49, 132, 51, 102);
  c.closePath(); c.fillStyle = skin.color; c.fill();
  c.save(); c.clip();
  c.beginPath(); c.moveTo(132, 65); c.bezierCurveTo(151, 116, 127, 143, 91, 145);
  c.quadraticCurveTo(128, 158, 153, 126); c.lineTo(153, 65); c.closePath();
  c.fillStyle = skin.shade; c.fill();
  c.fillStyle = shade(skin.color, .15);
  c.beginPath(); c.ellipse(76, 94, 15, 5, -.25, 0, Math.PI * 2); c.fill();
  c.restore(); ink(c);

  // Front hair
  if (hs === 'fade') {
    c.beginPath(); c.ellipse(100, 78, 47, 20, 0, Math.PI, Math.PI * 2); c.fillStyle = hair; c.fill(); ink(c);
    line(c, [54, 83, 54, 99], hair, 5); line(c, [146, 83, 146, 99], hair, 5);
  } else if (hs === 'bangs') {
    c.beginPath(); c.moveTo(52, 105); c.lineTo(52, 76); c.quadraticCurveTo(100, 48, 148, 76);
    c.lineTo(148, 105); c.lineTo(137, 88); c.lineTo(64, 88); c.lineTo(52, 105); c.fillStyle = hair; c.fill(); ink(c);
  } else if (hs === 'spiky') {
    c.beginPath(); c.moveTo(51, 99);
    [[43, 76], [57, 77], [55, 57], [73, 67], [83, 48], [96, 64], [113, 47], [122, 65], [143, 55], [143, 75], [158, 78], [148, 101], [136, 82], [65, 82]].forEach(([a, b]) => c.lineTo(a, b));
    c.closePath(); c.fillStyle = hair; c.fill(); ink(c);
  } else if (hs === 'bob') {
    c.beginPath(); c.moveTo(50, 126); c.bezierCurveTo(39, 53, 151, 48, 151, 91);
    c.quadraticCurveTo(155, 119, 145, 130); c.quadraticCurveTo(143, 94, 126, 80);
    c.quadraticCurveTo(99, 99, 62, 91); c.quadraticCurveTo(57, 109, 50, 126); c.fillStyle = hair; c.fill(); ink(c);
  } else if (hs === 'twists') {
    for (let i = 0; i < 6; i++) {
      const xx = 59 + i * 16;
      line(c, [xx, 72, xx + (i < 3 ? -3 : 3), 88 + (i % 2) * 4], hair, 12);
    }
  } else if (hs === 'puffs') {
    for (let i = 0; i < 7; i++) ellipse(c, 58 + i * 14, 79 + Math.abs(i - 3) * 1.5, 11, 10, hair);
  }

  // Hand-drawn hair strands and curls.
  c.save();
  c.strokeStyle = shade(hair, .28); c.lineWidth = 1.8; c.lineCap = 'round';
  if (hs === 'puffs' || hs === 'twists') {
    for (const side of [-1, 1]) {
      for (let i = 0; i < 7; i++) {
        const xx = 100 + side * (hs === 'puffs' ? 45 + (i % 3) * 10 : 43 + (i % 4) * 3);
        const yy = hs === 'puffs' ? 60 + i * 5 : 91 + i * 8;
        c.beginPath(); c.moveTo(xx - 3, yy); c.quadraticCurveTo(xx + 2, yy - 3, xx + 4, yy + 2); c.stroke();
      }
    }
  } else {
    for (let i = 0; i < 6; i++) {
      c.beginPath(); c.moveTo(65 + i * 13, 76);
      c.quadraticCurveTo(70 + i * 12, 84, 62 + i * 14, hs === 'bob' || hs === 'bangs' ? 111 : 88); c.stroke();
    }
  }
  c.restore();

  // Eyes, cheeks, smile
  for (const ex of [82, 118]) {
    line(c, [ex - 8, 94, ex, 91 + (ex > 100 ? -1 : 0), ex + 8, 94], INK, 3);
    ellipse(c, ex, 108, 9, 11, '#fffdf8');
    ellipse(c, ex + 1, 109, 5.5, 7.5, '#211a25');
    ellipse(c, ex + 3, 106, 2.2, 2.5, '#ffffff');
  }
  ellipse(c, 68, 124, 9, 5, 'rgba(255,105,125,.38)');
  ellipse(c, 132, 124, 9, 5, 'rgba(255,105,125,.38)');
  c.beginPath(); c.moveTo(85, 126); c.quadraticCurveTo(100, 145, 116, 126); c.closePath();
  c.fillStyle = '#4b2026'; c.fill(); ink(c);
  c.beginPath(); c.moveTo(89, 128); c.lineTo(112, 128); c.lineTo(109, 132); c.lineTo(92, 132); c.closePath();
  c.fillStyle = '#fff'; c.fill(); ink(c);

  c.beginPath(); c.moveTo(100, 112); c.quadraticCurveTo(95, 120, 103, 120);
  c.strokeStyle = skin.shade; c.lineWidth = 2.8; c.stroke();
  c.fillStyle = '#e98272'; c.beginPath(); c.ellipse(101, 134, 6, 2.5, 0, 0, Math.PI * 2); c.fill();

  // Shades
  if (L.shades === 'shades-star') {
    star(c, 81, 108, 18, '#ff4fa3'); star(c, 119, 108, 18, '#ff4fa3');
    star(c, 81, 108, 11, '#30204e'); star(c, 119, 108, 11, '#30204e');
    line(c, [94, 107, 106, 107], '#ff4fa3', 4);
  } else if (L.shades === 'shades-gold') {
    ellipse(c, 81, 109, 16, 12, '#ffd447'); ellipse(c, 119, 109, 16, 12, '#ffd447');
    ellipse(c, 81, 109, 12, 8.5, '#35445e'); ellipse(c, 119, 109, 12, 8.5, '#35445e');
    line(c, [95, 105, 105, 105], '#ffd447', 3);
  } else if (L.shades === 'shades-visor') {
    rect(c, 61, 98, 78, 22, 10, '#22e5f2');
    rect(c, 65, 102, 70, 13, 6, '#7c4dff');
    line(c, [73, 105, 105, 105], '#d5fcff', 3);
  }

  // Headphones band
  const hp = L.headphones === 'phones-gold' ? '#ffd447' : L.headphones === 'phones-neon' ? '#36f5ff' : ch.headphones;
  c.beginPath(); c.arc(100, 103, 57, Math.PI * 1.04, Math.PI * 1.96);
  c.strokeStyle = '#211b3d'; c.lineWidth = 12; c.stroke();
  c.strokeStyle = hp; c.lineWidth = 6; c.stroke();

  // Jester hat
  let h1 = ch.color, h2 = ch.secondary, h3 = ch.id === 'lil' ? '#d9583d' : '#3f8c83';
  if (L.hat === 'hat-gold') { h1 = '#ffd447'; h2 = '#f0a91e'; h3 = '#ffe98a'; }
  if (L.hat === 'hat-neon') { h1 = '#25f0df'; h2 = '#ff3fd0'; h3 = '#a3ff3d'; }
  if (L.hat === 'hat-platinum') { h1 = '#e8f1ff'; h2 = '#b8c9e8'; h3 = '#ffffff'; }
  c.save();
  if (L.hat === 'hat-neon' || L.hat === 'hat-platinum') { c.shadowColor = L.hat === 'hat-neon' ? '#36f5ff' : '#ffffff'; c.shadowBlur = 14; }
  c.beginPath(); c.moveTo(57, 77); c.quadraticCurveTo(35, 25, 19, 48); c.quadraticCurveTo(48, 43, 79, 65); c.closePath();
  c.fillStyle = h1; c.fill(); ink(c);
  c.beginPath(); c.moveTo(121, 65); c.quadraticCurveTo(151, 24, 181, 43); c.quadraticCurveTo(153, 43, 144, 78); c.closePath();
  c.fillStyle = h2; c.fill(); ink(c);
  c.beginPath(); c.moveTo(53, 79);
  c.quadraticCurveTo(43, 35, 25, 43);
  c.quadraticCurveTo(65, 12, 91, 57);
  c.quadraticCurveTo(100, 18, 112, 13);
  c.quadraticCurveTo(119, 39, 124, 57);
  c.quadraticCurveTo(151, 13, 179, 39);
  c.quadraticCurveTo(151, 40, 147, 79);
  c.closePath(); c.fillStyle = h1; c.fill(); ink(c);

  c.beginPath(); c.moveTo(88, 77); c.quadraticCurveTo(96, 28, 112, 13);
  c.quadraticCurveTo(119, 44, 132, 77); c.closePath(); c.fillStyle = h3; c.fill(); ink(c);
  c.beginPath(); c.moveTo(124, 77); c.quadraticCurveTo(148, 25, 179, 39);
  c.quadraticCurveTo(151, 43, 147, 79); c.closePath(); c.fillStyle = h2; c.fill(); ink(c);
  rect(c, 51, 70, 99, 17, 8, h2);
  if (L.hat === 'hat-platinum') {
    c.beginPath(); c.moveTo(65, 72); c.lineTo(65, 48); c.lineTo(82, 60); c.lineTo(100, 40);
    c.lineTo(118, 60); c.lineTo(135, 48); c.lineTo(135, 72); c.closePath();
    c.fillStyle = '#f4f7ff'; c.fill(); ink(c); c.strokeStyle = '#a9b9dc'; c.lineWidth = 2; c.stroke();
    star(c, 100, 60, 6, '#8beaff');
  }
  c.save();
  c.setLineDash([3, 4]);
  line(c, [57, 78, 144, 78], shade(h2, -.35), 1.8);
  c.restore();
  line(c, [65, 67, 43, 43], shade(h1, -.25), 3);
  line(c, [139, 67, 155, 42], shade(h2, -.25), 3);
  for (const [bx, by] of [[25, 43], [112, 13], [179, 39]]) {
    ellipse(c, bx, by, 10, 10, '#ffd84a');
    ellipse(c, bx - 3, by - 3, 3, 3, '#fff6bd');
    line(c, [bx - 5, by + 3, bx + 5, by + 3], '#b98216', 2);
  }
  c.restore();

  // Ear cups
  for (const side of [-1, 1]) {
    const xx = side < 0 ? 36 : 148;
    c.save();
    if (L.headphones === 'phones-neon') { c.shadowColor = '#36f5ff'; c.shadowBlur = 12; }
    rect(c, xx, 88, 17, 39, 8, '#211b3d');
    rect(c, xx + 3, 91, 11, 33, 5, hp);
    c.restore();
  }
  c.restore();
}

const cache = new Map<string, string>();
export function avatarImage(look: Look, className = '', alt?: string): string {
  const key = JSON.stringify(look);
  let url = cache.get(key);
  if (!url) {
    let canvas: HTMLCanvasElement | null = null;
    try { canvas = document.createElement('canvas'); } catch { canvas = null; }
    if (canvas) {
      canvas.width = 240; canvas.height = 288;
      let ctx: CanvasRenderingContext2D | null = null;
      try { ctx = canvas.getContext('2d'); } catch { ctx = null; }
      if (ctx) {
        drawJester(ctx, look, 120, 284, 1.16);
        try { url = canvas.toDataURL('image/png'); } catch { url = ''; }
      }
    }
    if (url) {
      if (cache.size > 100) cache.clear();
      cache.set(key, url);
    }
  }
  const label = alt ?? CHARACTERS[look.id].name;
  return url ? `<img class="avatar ${className}" src="${url}" alt="${label.replace(/"/g, '&quot;')}" draggable="false">` :
    `<span class="avatar avatar-fallback ${className}" aria-label="${label.replace(/"/g, '&quot;')}">🎵</span>`;
}
