import { barDuration, positionAt, stepOffset, type PlayMode, type Project, type Section } from './sequencer.ts';
import { createMixBus, schedulePosition } from './synth.ts';
import { createVoiceChain, type VoiceMode } from './voice.ts';
import type { Balance, VocalTake } from './transport.ts';

export interface PCMAudio {
  sampleRate: number;
  numberOfChannels: number;
  length: number;
  getChannelData(channel: number): Float32Array;
}

export function floatToPCM16(sample: number): number {
  if (!Number.isFinite(sample)) return 0;
  const s = Math.max(-1, Math.min(1, sample));
  return s < 0 ? Math.round(s * 32768) : Math.round(s * 32767);
}

export function encodeWAV(audio: PCMAudio): ArrayBuffer {
  const channels = audio.numberOfChannels;
  const sr = audio.sampleRate;
  if (!Number.isInteger(channels) || channels < 1 || channels > 2) throw new Error('WAV supports mono or stereo');
  if (!Number.isInteger(sr) || sr <= 0) throw new Error('Invalid sample rate');
  const dataSize = audio.length * channels * 2;
  const buffer = new ArrayBuffer(44 + dataSize);
  const v = new DataView(buffer);
  const text = (offset: number, s: string) => { for (let i = 0; i < s.length; i++) v.setUint8(offset + i, s.charCodeAt(i)); };
  text(0, 'RIFF');
  v.setUint32(4, 36 + dataSize, true);
  text(8, 'WAVE');
  text(12, 'fmt ');
  v.setUint32(16, 16, true);
  v.setUint16(20, 1, true);
  v.setUint16(22, channels, true);
  v.setUint32(24, sr, true);
  v.setUint32(28, sr * channels * 2, true);
  v.setUint16(32, channels * 2, true);
  v.setUint16(34, 16, true);
  text(36, 'data');
  v.setUint32(40, dataSize, true);
  const data = Array.from({ length: channels }, (_, c) => audio.getChannelData(c));
  let offset = 44;
  for (let i = 0; i < audio.length; i++) {
    for (let c = 0; c < channels; c++) {
      v.setInt16(offset, floatToPCM16(data[c][i]), true);
      offset += 2;
    }
  }
  return buffer;
}

export interface RenderOptions {
  project: Project;
  mode: PlayMode;
  section: Section;
  vocal?: VocalTake | null;
  voiceMode?: VoiceMode;
  balance?: Balance;
  sampleRate?: number;
}

export function arrangementDuration(p: Project, mode: PlayMode): number {
  return barDuration(p.bpm) * (mode === 'song' ? Math.max(1, p.arrangement.length) * p.bars : 1);
}

/** Duration of the musical content, excluding the short release tail. */
export function contentDuration(o: Pick<RenderOptions, 'project' | 'mode' | 'vocal'>): number {
  const base = arrangementDuration(o.project, o.mode);
  if (!o.vocal) return base;
  // Repeat the beat for as many whole loops as the recorded vocal covers.
  const loops = Math.max(1, Math.ceil((o.vocal.duration - .02) / base));
  return loops * base;
}

export const EXPORT_TAIL = 1.2;

export async function renderAudio(o: RenderOptions): Promise<AudioBuffer> {
  const Offline = window.OfflineAudioContext || (window as any).webkitOfflineAudioContext;
  if (!Offline) throw new Error('Audio export is not supported on this device.');
  const sr = o.sampleRate ?? 44100;
  const p = o.vocal ? o.vocal.project : o.project;
  const mode = o.vocal ? o.vocal.mode : o.mode;
  const section = o.vocal ? o.vocal.section : o.section;
  const duration = contentDuration({ project: p, mode, vocal: o.vocal });
  const ctx: OfflineAudioContext = new Offline(2, Math.ceil((duration + EXPORT_TAIL) * sr), sr);
  const master = ctx.createGain();
  master.gain.value = .9;
  master.connect(ctx.destination);
  const beat = ctx.createGain();
  beat.gain.value = o.vocal ? (o.balance?.beat ?? 1) : 1;
  beat.connect(master);
  const bus = createMixBus(ctx, p, beat);
  const steps = Math.round(duration / (barDuration(p.bpm) / 16));
  const lastBass: { note?: number } = {};
  for (let i = 0; i < steps; i++) {
    schedulePosition(ctx, bus, p, positionAt(p, i, mode, section), stepOffset(i, p.bpm, p.swing), lastBass);
  }
  if (o.vocal) {
    const vocal = ctx.createGain();
    vocal.gain.value = o.balance?.vocal ?? 1;
    vocal.connect(master);
    const chain = createVoiceChain(ctx, o.voiceMode ?? 'clean', p.bpm, vocal);
    const src = ctx.createBufferSource();
    src.buffer = o.vocal.buffer;
    src.connect(chain.input);
    src.start(0);
  }
  return await ctx.startRendering();
}

export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.rel = 'noopener';
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}

export async function exportWAV(o: RenderOptions): Promise<Blob> {
  const rendered = await renderAudio(o);
  const wav = encodeWAV(rendered);
  const blob = new Blob([wav], { type: 'audio/wav' });
  downloadBlob(blob, o.vocal ? 'lil-producer-full-track.wav' : 'lil-producer-beat.wav');
  return blob;
}
