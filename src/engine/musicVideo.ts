import { positionAt, stepDuration, type PlayMode, type Project, type Section } from './sequencer.ts';
import { drawJester, type Look } from './avatar.ts';

export type StageTheme = 'neon' | 'sunset' | 'galaxy';
export const THEMES: { id: StageTheme; name: string; colors: [string, string]; lights: string[] }[] = [
  { id: 'neon', name: 'Neon Stage', colors: ['#171044', '#4b167e'], lights: ['#ff4fa3', '#35e0e0', '#a99bff'] },
  { id: 'sunset', name: 'Sunset Rooftop', colors: ['#ff9a62', '#713b91'], lights: ['#ffe066', '#ff6b8b', '#ffcf9e'] },
  { id: 'galaxy', name: 'Galaxy Disco', colors: ['#080c2e', '#172b70'], lights: ['#a6f06e', '#55c8ff', '#f58cf0'] },
];

export const VIDEO_TYPES = [
  'video/webm;codecs=vp9,opus',
  'video/webm;codecs=vp8,opus',
  'video/webm',
  'video/mp4;codecs=avc1.42E01E,mp4a.40.2',
  'video/mp4',
];

export function pickVideoMimeType(isSupported?: (type: string) => boolean): string {
  const check = isSupported ?? (typeof MediaRecorder !== 'undefined' && typeof MediaRecorder.isTypeSupported === 'function'
    ? (t: string) => MediaRecorder.isTypeSupported(t) : undefined);
  if (!check) return '';
  for (const t of VIDEO_TYPES) {
    try { if (check(t)) return t; } catch { /* try next format */ }
  }
  return '';
}
export function videoExtension(mime: string): 'mp4' | 'webm' {
  return mime.toLowerCase().includes('mp4') ? 'mp4' : 'webm';
}
export function formatTimer(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

export interface StageState {
  beat: number; beatPhase: number; pulse: number; step: number;
  kick: number; snare: number; hat: number; section: Section; bar: number;
}
export function stageState(project: Project, elapsed: number, mode: PlayMode = 'loop', section: Section = 'verse', playing = true): StageState {
  if (!playing || elapsed < 0) return { beat: 0, beatPhase: 0, pulse: 0, step: 0, kick: 0, snare: 0, hat: 0, section, bar: 0 };
  const d = stepDuration(project.bpm);
  const beat = elapsed / (d * 4);
  const beatPhase = beat - Math.floor(beat);
  const index = Math.floor((elapsed + 1e-9) / d);
  const pos = positionAt(project, index, mode, section);
  let kick = 0, snare = 0, hat = 0;
  // Look back over recent steps for decaying hit envelopes.
  for (let back = 0; back < 8; back++) {
    const i = index - back;
    if (i < 0) break;
    const p = positionAt(project, i, mode, section);
    const time = i * d + (i % 2 === 1 ? d * project.swing : 0);
    const age = elapsed - time;
    if (age < -1e-9) continue;
    const pat = project.sections[p.section];
    if (pat.kick[p.step]) kick = Math.max(kick, Math.exp(-Math.max(0, age) * 9));
    if (pat.snare[p.step] || pat.clap[p.step]) snare = Math.max(snare, Math.exp(-Math.max(0, age) * 9));
    if (pat.hat[p.step]) hat = Math.max(hat, Math.exp(-Math.max(0, age) * 14));
  }
  return { beat, beatPhase, pulse: Math.exp(-beatPhase * 5), step: pos.step, kick, snare, hat, section: pos.section, bar: Math.floor(beat / 4) };
}

export interface StageScene {
  theme: StageTheme;
  state: StageState;
  player: Look;
  companions: Look[];
  video?: HTMLVideoElement | null;
  spectrum?: Uint8Array | null;
  effects?: string[];
  title?: string;
  count?: number;
  rival?: Look | null;
}

function rr(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number, fill: string) {
  c.beginPath(); c.roundRect(x, y, w, h, r); c.fillStyle = fill; c.fill();
}

export function drawStage(canvas: HTMLCanvasElement, scene: StageScene): void {
  const c = canvas.getContext('2d');
  if (!c) return;
  const w = canvas.width, h = canvas.height;
  const s = scene.state;
  const theme = THEMES.find(t => t.id === scene.theme) ?? THEMES[0];
  c.save();
  const bg = c.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, theme.colors[0]); bg.addColorStop(1, theme.colors[1]);
  c.fillStyle = bg; c.fillRect(0, 0, w, h);

  if (scene.theme === 'sunset') {
    c.fillStyle = '#ffe08a';
    c.beginPath(); c.arc(w * .5, h * .43, h * .22 + s.pulse * 5, 0, Math.PI * 2); c.fill();
    for (let i = 0; i < 14; i++) {
      const bh = h * (.15 + ((i * 37) % 11) / 40);
      c.fillStyle = i % 2 ? '#56336f' : '#432b62';
      c.fillRect(i * w / 14, h * .73 - bh, w / 14 - 4, bh);
      c.fillStyle = '#ffd98c';
      for (let j = 0; j < 4; j++) if ((i + j) % 3 !== 0) c.fillRect(i * w / 14 + 10, h * .73 - bh + 12 + j * 20, 8, 9);
    }
  } else {
    for (let i = 0; i < 55; i++) {
      const x = ((i * 127.3) % 997) / 997 * w;
      const y = ((i * 71.7) % 991) / 991 * h * .75;
      c.globalAlpha = .35 + .5 * Math.abs(Math.sin(s.beat * Math.PI / 2 + i));
      c.fillStyle = '#fff'; c.fillRect(x, y, i % 3 === 0 ? 3 : 2, i % 3 === 0 ? 3 : 2);
    }
    c.globalAlpha = 1;
    if (scene.theme === 'galaxy') {
      c.strokeStyle = 'rgba(180,220,255,.7)'; c.lineWidth = 2;
      c.beginPath(); c.moveTo(w / 2, 0); c.lineTo(w / 2, h * .12); c.stroke();
      const r = h * .1;
      const g = c.createRadialGradient(w / 2 - r / 3, h * .2 - r / 3, 2, w / 2, h * .2, r);
      g.addColorStop(0, '#fff'); g.addColorStop(.5, '#a9b8ff'); g.addColorStop(1, '#5546a8');
      c.fillStyle = g; c.beginPath(); c.arc(w / 2, h * .2, r, 0, Math.PI * 2); c.fill();
      c.strokeStyle = 'rgba(255,255,255,.45)';
      for (let i = -2; i <= 2; i++) {
        c.beginPath(); c.ellipse(w / 2, h * .2, Math.abs(Math.cos(s.beat * .3 + i)) * r, r, 0, 0, Math.PI * 2); c.stroke();
      }
    }
  }

  const video = scene.video;
  if (video && video.readyState >= 2 && video.videoWidth > 0) {
    const scale = Math.max(w / video.videoWidth, h / video.videoHeight);
    const vw = video.videoWidth * scale, vh = video.videoHeight * scale;
    c.save();
    c.globalAlpha = .88;
    c.translate(w, 0); c.scale(-1, 1);
    c.drawImage(video, (w - vw) / 2, (h - vh) / 2, vw, vh);
    c.restore();
  }

  // Sweeping spotlights
  c.save();
  c.globalCompositeOperation = 'screen';
  for (let i = 0; i < 3; i++) {
    const origin = w * (i + .5) / 3;
    const target = w / 2 + Math.sin(s.beat * Math.PI / 2 + i * 2.1) * w * .42;
    const g = c.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, theme.lights[i] + 'aa');
    g.addColorStop(1, theme.lights[i] + '11');
    c.globalAlpha = .35 + s.pulse * .3 + s.snare * .2;
    c.fillStyle = g;
    c.beginPath(); c.moveTo(origin - 12, 0); c.lineTo(origin + 12, 0);
    c.lineTo(target + w * .15, h); c.lineTo(target - w * .15, h); c.closePath(); c.fill();
  }
  c.restore();

  // Dance floor
  const floor = h * .72;
  c.fillStyle = 'rgba(15,10,40,.55)'; c.fillRect(0, floor, w, h - floor);
  for (let row = 0; row < 3; row++) {
    for (let col = 0; col < 10; col++) {
      const on = (col + row + Math.floor(s.beat)) % 3 === 0;
      c.fillStyle = theme.lights[(col + row) % 3];
      c.globalAlpha = on ? .18 + s.kick * .4 : .08;
      c.fillRect(col * w / 10 + 2, floor + row * (h - floor) / 3 + 2, w / 10 - 4, (h - floor) / 3 - 4);
    }
  }
  c.globalAlpha = 1;

  // EQ bars
  const bars = 32;
  for (let i = 0; i < bars; i++) {
    const real = scene.spectrum && scene.spectrum.length ? scene.spectrum[Math.floor(i / bars * scene.spectrum.length * .7)] / 255 : 0;
    const synth = (s.kick * .55 + s.snare * .25 + s.hat * .15) * (.45 + .55 * Math.abs(Math.sin(i * 1.7 + Math.floor(s.beat * 4))));
    const level = Math.max(real, synth);
    const bh = 5 + level * h * .27;
    c.fillStyle = theme.lights[i % 3];
    c.globalAlpha = .78;
    c.shadowColor = c.fillStyle; c.shadowBlur = 10;
    c.fillRect(i * w / bars + 3, h - bh, w / bars - 6, bh);
  }
  c.shadowBlur = 0; c.globalAlpha = 1;

  // Speakers
  for (const side of [0, 1]) {
    const sw = w * .13, sh = h * .34;
    const x = side === 0 ? w * .025 : w - w * .025 - sw;
    const y = h - sh - h * .04 - s.kick * 8;
    rr(c, x, y, sw, sh, 12, '#171426');
    c.strokeStyle = theme.lights[side]; c.lineWidth = 3; c.stroke();
    for (const [cy, radius] of [[y + sh * .28, sw * .23], [y + sh * .68, sw * .36]]) {
      c.fillStyle = '#39334f'; c.beginPath(); c.arc(x + sw / 2, cy, radius, 0, Math.PI * 2); c.fill();
      c.fillStyle = '#0d0b19'; c.beginPath(); c.arc(x + sw / 2, cy, radius * (.65 + s.kick * .25), 0, Math.PI * 2); c.fill();
      c.fillStyle = theme.lights[side]; c.beginPath(); c.arc(x + sw / 2, cy, radius * .22, 0, Math.PI * 2); c.fill();
    }
  }

  // Floating notes
  c.textAlign = 'center'; c.textBaseline = 'middle';
  for (let i = 0; i < 9; i++) {
    const cycle = ((s.beat / 4) + i / 9) % 1;
    const x = w * (.12 + ((i * .173) % .78)) + Math.sin(s.beat * Math.PI + i) * 15;
    const y = h * (.85 - cycle * .75);
    c.globalAlpha = Math.sin(cycle * Math.PI) * .9;
    c.fillStyle = theme.lights[i % 3];
    c.font = `bold ${Math.round(h * (.055 + s.pulse * .018))}px sans-serif`;
    c.fillText(i % 2 ? '♫' : '♪', x, y);
  }
  c.globalAlpha = 1;

  for (const effect of scene.effects ?? []) {
    for (let i = 0; i < 22; i++) {
      const t = ((s.beat / 8) + i / 22) % 1;
      const x = ((i * 83.7) % 100) / 100 * w;
      c.fillStyle = theme.lights[i % 3];
      if (effect === 'fx-confetti') {
        c.save(); c.translate(x, t * h); c.rotate(s.beat + i); c.fillRect(-4, -7, 8, 14); c.restore();
      } else if (effect === 'fx-bubbles') {
        c.strokeStyle = 'rgba(255,255,255,.55)'; c.lineWidth = 2;
        c.beginPath(); c.arc(x + Math.sin(t * 8 + i) * 12, h - t * h, 6 + i % 5 * 3, 0, Math.PI * 2); c.stroke();
      } else if (effect === 'fx-stars' && i % 3 === 0) {
        c.font = '20px sans-serif'; c.fillText('✦', (x + t * w * .3) % w, t * h * .6);
      }
    }
  }

  // Dancers. With a camera, keep the center clear for the child.
  const hasCamera = !!(video && video.readyState >= 2 && video.videoWidth > 0);
  const baseScale = h / 240;
  const energy = .35 + .65 * Math.max(s.pulse, s.kick, s.snare);
  if (scene.rival) {
    drawJester(c, scene.player, w * .34, h * .97, baseScale * .65, s.beat, energy);
    drawJester(c, scene.rival, w * .66, h * .97, baseScale * .65, s.beat, energy);
  } else {
    drawJester(c, scene.player, hasCamera ? w * .23 : w * .5, h * .98, baseScale * (hasCamera ? .55 : .68), s.beat, energy);
    const companions = scene.companions.slice(0, 4);
    const slots = hasCamera ? [.77, .88, .12, .65] : [.25, .75, .12, .88];
    companions.forEach((look, i) => {
      drawJester(c, look, w * slots[i], h * .98, baseScale * (i < 2 ? .49 : .4), s.beat, energy);
    });
  }

  if (scene.title) {
    c.font = `bold ${Math.round(h * .055)}px sans-serif`;
    c.textAlign = 'left'; c.textBaseline = 'top';
    c.fillStyle = 'rgba(12,9,35,.55)';
    const tw = c.measureText(scene.title).width;
    rr(c, 14, 12, Math.min(w - 28, tw + 24), h * .055 + 16, 12, 'rgba(12,9,35,.55)');
    c.fillStyle = '#fff'; c.fillText(scene.title, 26, 20, w - 52);
  }
  if (scene.count) {
    c.fillStyle = 'rgba(10,8,30,.4)'; c.fillRect(0, 0, w, h);
    c.fillStyle = '#fff'; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.font = `bold ${Math.round(h * .3)}px sans-serif`;
    c.fillText(String(scene.count), w / 2, h / 2);
  }
  c.restore();
}

export class CameraController {
  stream: MediaStream | null = null;
  video: HTMLVideoElement | null = null;
  private generation = 0;

  async start(): Promise<{ ok: boolean; message: string }> {
    this.stop();
    const gen = this.generation;
    try {
      if (!navigator.mediaDevices?.getUserMedia) throw new Error('unavailable');
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user' }, audio: false });
      if (gen !== this.generation) {
        stream.getTracks().forEach(t => t.stop());
        return { ok: false, message: 'Camera turned off.' };
      }
      const video = document.createElement('video');
      video.muted = true; video.playsInline = true; video.autoplay = true;
      video.srcObject = stream;
      this.stream = stream; this.video = video;
      await video.play();
      return { ok: true, message: 'Camera on. Your video stays on this device.' };
    } catch {
      if (gen === this.generation) this.stop();
      return { ok: false, message: 'Camera unavailable or permission denied. Stage Avatar mode is ready — your Jester will dance for you!' };
    }
  }
  stop(): void {
    this.generation++;
    this.stream?.getTracks().forEach(t => t.stop());
    if (this.video) { this.video.pause(); this.video.srcObject = null; }
    this.stream = null; this.video = null;
  }
}

export class StageRecorder {
  private recorder: MediaRecorder | null = null;
  private canvasStream: MediaStream | null = null;
  private chunks: Blob[] = [];
  private resolveStop: ((blob: Blob | null) => void) | null = null;
  private stopped: Promise<Blob | null> | null = null;

  get active(): boolean { return !!this.recorder && this.recorder.state !== 'inactive'; }

  start(canvas: HTMLCanvasElement, audio: MediaStream): void {
    if (typeof MediaRecorder === 'undefined' || typeof canvas.captureStream !== 'function')
      throw new Error('Video recording is not supported on this device.');
    this.canvasStream = canvas.captureStream(30);
    const stream = new MediaStream([...this.canvasStream.getVideoTracks(), ...audio.getAudioTracks()]);
    const mime = pickVideoMimeType();
    let recorder: MediaRecorder;
    try {
      recorder = mime ? new MediaRecorder(stream, { mimeType: mime }) : new MediaRecorder(stream);
      this.chunks = [];
      this.stopped = new Promise(resolve => { this.resolveStop = resolve; });
      recorder.ondataavailable = e => { if (e.data && e.data.size) this.chunks.push(e.data); };
      recorder.onstop = () => {
        const type = recorder.mimeType || mime || this.chunks[0]?.type || 'video/webm';
        const blob = this.chunks.length ? new Blob(this.chunks, { type }) : null;
        this.cleanup();
        this.resolveStop?.(blob);
      };
      recorder.onerror = () => {
        this.cleanup();
        this.resolveStop?.(null);
      };
      recorder.start(250);
      this.recorder = recorder;
    } catch (err) {
      this.cleanup();
      throw err;
    }
  }

  stop(): Promise<Blob | null> {
    if (this.recorder && this.recorder.state !== 'inactive') {
      this.recorder.stop();
      return this.stopped ?? Promise.resolve(null);
    }
    return Promise.resolve(null);
  }
  private cleanup(): void {
    this.canvasStream?.getTracks().forEach(t => t.stop());
    this.canvasStream = null;
  }
}
