import { clone, midiHz, type PlayMode, type Project, type Section } from './sequencer.ts';
import type { VocalTake } from './transport.ts';

export interface RecorderCallbacks {
  onLevel?: (level: number) => void;
  onError?: (message: string) => void;
}

export function micErrorMessage(err: unknown): string {
  const name = (err as { name?: string })?.name;
  if (name === 'NotAllowedError' || name === 'SecurityError' || name === 'PermissionDeniedError')
    return 'Microphone access is turned off. You can still make beats, or ask a grown-up to allow the microphone. Try the practice vocal instead!';
  if (name === 'NotFoundError' || name === 'DevicesNotFoundError')
    return 'No microphone was found. You can still make beats or use the practice vocal.';
  return 'The microphone is not available right now. You can still make beats or use the practice vocal.';
}

/** Align captured chunks to the exact audio-clock start of the beat. */
export function assembleChunks(chunks: { time: number; data: Float32Array }[], startTime: number, endTime: number, sampleRate: number): Float32Array {
  const length = Math.max(1, Math.round((endTime - startTime) * sampleRate));
  const out = new Float32Array(length);
  for (const c of chunks) {
    const offset = Math.round((c.time - startTime) * sampleRate);
    const from = Math.max(0, -offset);
    const to = Math.min(c.data.length, length - offset);
    if (to > from) out.set(c.data.subarray(from, to), offset + from);
  }
  return out;
}

export class VocalRecorder {
  private stream: MediaStream | null = null;
  private source: MediaStreamAudioSourceNode | null = null;
  private processor: ScriptProcessorNode | null = null;
  private silent: GainNode | null = null;
  analyser: AnalyserNode | null = null;
  private chunks: { time: number; data: Float32Array }[] = [];
  private ctx: AudioContext | null = null;
  private startTime = 0;
  private project: Project | null = null;
  private mode: PlayMode = 'loop';
  private section: Section = 'verse';
  private generation = 0;
  active = false;

  async prepare(ctx: AudioContext, project: Project, mode: PlayMode, section: Section, cb: RecorderCallbacks = {}): Promise<void> {
    this.cancel();
    const gen = this.generation;
    if (!navigator.mediaDevices?.getUserMedia) throw Object.assign(new Error('Microphone unavailable'), { name: 'NotFoundError' });
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    if (gen !== this.generation) {
      stream.getTracks().forEach(t => t.stop());
      throw Object.assign(new Error('Recording cancelled'), { name: 'AbortError' });
    }
    this.ctx = ctx;
    this.stream = stream;
    this.project = clone(project);
    this.mode = mode;
    this.section = section;
    this.chunks = [];
    try {
      this.source = ctx.createMediaStreamSource(stream);
      this.analyser = ctx.createAnalyser();
      this.analyser.fftSize = 1024;
      this.processor = ctx.createScriptProcessor(2048, 1, 1);
      this.silent = ctx.createGain();
      this.silent.gain.value = 0;
      this.source.connect(this.analyser);
      this.source.connect(this.processor);
      this.processor.connect(this.silent);
      this.silent.connect(ctx.destination);
      this.processor.onaudioprocess = e => {
        if (!this.active) return;
        const data = new Float32Array(e.inputBuffer.getChannelData(0));
        // playbackTime is when this block is output; the captured block began one buffer earlier.
        const time = e.playbackTime - data.length / ctx.sampleRate;
        this.chunks.push({ time, data });
        let sum = 0;
        for (let i = 0; i < data.length; i++) sum += data[i] * data[i];
        cb.onLevel?.(Math.sqrt(sum / data.length));
      };
      this.active = true;
    } catch (err) {
      this.cancel();
      throw err;
    }
  }

  markStart(time: number): void { this.startTime = time; }

  finish(endTime?: number): VocalTake | null {
    if (!this.active || !this.ctx || !this.project) { this.cancel(); return null; }
    const ctx = this.ctx;
    const end = endTime ?? ctx.currentTime;
    const data = assembleChunks(this.chunks, this.startTime, Math.max(end, this.startTime + 1 / ctx.sampleRate), ctx.sampleRate);
    const buffer = ctx.createBuffer(1, data.length, ctx.sampleRate);
    buffer.copyToChannel(data as Float32Array<ArrayBuffer>, 0);
    const take: VocalTake = {
      buffer, project: this.project, mode: this.mode, section: this.section,
      duration: buffer.duration, synthetic: false,
    };
    this.cancel();
    return take;
  }

  cancel(): void {
    this.generation++;
    this.active = false;
    if (this.processor) this.processor.onaudioprocess = null;
    for (const n of [this.source, this.processor, this.silent, this.analyser]) {
      try { n?.disconnect(); } catch { /* ignore */ }
    }
    this.stream?.getTracks().forEach(t => t.stop());
    this.stream = null; this.source = null; this.processor = null; this.silent = null; this.analyser = null;
    this.chunks = [];
  }
}

/** A synthesized practice hook for children who prefer not to use the microphone. */
export function createPracticeTake(ctx: BaseAudioContext, project: Project, mode: PlayMode, section: Section, duration: number): VocalTake {
  const sr = ctx.sampleRate;
  const buffer = ctx.createBuffer(1, Math.max(1, Math.ceil(duration * sr)), sr);
  const d = buffer.getChannelData(0);
  const beat = 60 / project.bpm;
  const melody = project.harmony === 'major' ? [72, 69, 69, 71] : [72, 75, 79, 75];
  let phase = 0;
  for (let i = 0; i < d.length; i++) {
    const t = i / sr;
    const b = Math.floor(t / beat);
    const local = t - b * beat;
    const hz = midiHz(melody[b % 4]);
    phase += 2 * Math.PI * hz / sr;
    const env = Math.min(1, local / .03) * Math.max(0, Math.min(1, (beat * .85 - local) / .08));
    d[i] = env * .28 * (Math.sin(phase) + .35 * Math.sin(phase * 2) + .15 * Math.sin(phase * 3));
  }
  return { buffer, project: clone(project), mode, section, duration: buffer.duration, synthetic: true };
}
