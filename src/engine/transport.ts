import {
  clone, positionAt, stepDuration, timelineLength, type PlayMode, type Position, type Project, type Section,
} from './sequencer.ts';
import { createMixBus, playClick, playSound, schedulePosition, updateMixBus, type MixBus } from './synth.ts';
import { createVoiceChain, type VoiceChain, type VoiceMode } from './voice.ts';

export interface VocalTake {
  buffer: AudioBuffer;
  project: Project;
  mode: PlayMode;
  section: Section;
  duration: number;
  synthetic: boolean;
}
export interface Balance { beat: number; vocal: number; }

export interface PlayOptions {
  project: Project;
  mode?: PlayMode;
  section?: Section;
  loop?: boolean;
  countIn?: boolean;
  vocal?: VocalTake | null;
  voiceMode?: VoiceMode;
  balance?: Balance;
  owner?: string;
  onStart?: (time: number) => void;
  onCount?: (count: number) => void;
  onEnd?: (completed: boolean) => void;
}

export interface TransportState {
  playing: boolean;
  counting: boolean;
  count: number;
  position: Position | null;
  elapsed: number;
  owner: string;
}

export class Transport {
  ctx: AudioContext | null = null;
  master: GainNode | null = null;
  analyser: AnalyserNode | null = null;
  capture: MediaStreamAudioDestinationNode | null = null;
  private bus: MixBus | null = null;
  private beatGain: GainNode | null = null;
  private vocalGain: GainNode | null = null;
  private voice: VoiceChain | null = null;
  private vocalSource: AudioBufferSourceNode | null = null;
  private timer: ReturnType<typeof setInterval> | null = null;
  private opts: PlayOptions | null = null;
  private startTime = 0;
  private nextIndex = 0;
  private nextTime = 0;
  private events: { time: number; pos: Position }[] = [];
  private counts: { time: number; count: number }[] = [];
  private lastBass: { note?: number } = {};
  private started = false;
  playing = false;
  listeners = new Set<() => void>();

  async ensure(): Promise<AudioContext> {
    if (!this.ctx) {
      const AC = window.AudioContext || (window as any).webkitAudioContext;
      if (!AC) throw new Error('Web Audio is not available on this device.');
      this.ctx = new AC() as AudioContext;
      this.master = this.ctx.createGain();
      this.master.gain.value = .9;
      this.analyser = this.ctx.createAnalyser();
      this.analyser.fftSize = 256;
      this.analyser.smoothingTimeConstant = .75;
      this.master.connect(this.analyser);
      this.analyser.connect(this.ctx.destination);
    }
    if (this.ctx.state !== 'running') {
      try { await this.ctx.resume(); } catch { /* user gesture may be required */ }
    }
    return this.ctx;
  }

  async start(opts: PlayOptions): Promise<void> {
    this.stop();
    const ctx = await this.ensure();
    // Another start may have occurred while awaiting resume.
    this.stop();
    this.opts = opts;
    this.beatGain = ctx.createGain();
    this.beatGain.gain.value = opts.balance?.beat ?? 1;
    this.beatGain.connect(this.master!);
    this.vocalGain = ctx.createGain();
    this.vocalGain.gain.value = opts.balance?.vocal ?? 1;
    this.vocalGain.connect(this.master!);
    if (this.capture) {
      this.beatGain.connect(this.capture);
      this.vocalGain.connect(this.capture);
    }
    this.bus = createMixBus(ctx, opts.project, this.beatGain);
    const beat = 60 / opts.project.bpm;
    const first = ctx.currentTime + .08;
    this.counts = [];
    if (opts.countIn) {
      for (let i = 0; i < 4; i++) {
        playClick(ctx, this.master!, first + i * beat, i === 0);
        this.counts.push({ time: first + i * beat, count: i + 1 });
      }
    }
    this.startTime = first + (opts.countIn ? beat * 4 : 0);
    this.nextIndex = 0;
    this.nextTime = this.startTime;
    this.events = [];
    this.lastBass = {};
    this.started = false;
    this.playing = true;

    if (opts.vocal) {
      this.voice = createVoiceChain(ctx, opts.voiceMode ?? 'clean', opts.project.bpm, this.vocalGain);
      this.vocalSource = ctx.createBufferSource();
      this.vocalSource.buffer = opts.vocal.buffer;
      this.vocalSource.connect(this.voice.input);
      this.vocalSource.start(this.startTime);
    }
    this.tick();
    this.timer = setInterval(() => this.tick(), 25);
    this.emit();
  }

  private emit() { for (const l of this.listeners) l(); }

  private tick(): void {
    if (!this.playing || !this.ctx || !this.opts || !this.bus) return;
    const ctx = this.ctx, o = this.opts, p = o.project;
    const mode = o.mode ?? 'loop';
    const len = timelineLength(p, mode);
    const loop = o.loop ?? mode === 'loop';
    if (!this.started && ctx.currentTime >= this.startTime) {
      this.started = true;
      o.onStart?.(this.startTime);
    }
    // If the tab was suspended, skip missed steps rather than firing a burst.
    if (this.nextTime < ctx.currentTime - .25) {
      while (this.nextTime < ctx.currentTime - .05) {
        if (!loop && this.nextIndex >= len) break;
        this.advance(p);
      }
    }
    while (this.nextTime < ctx.currentTime + .12) {
      if (!loop && this.nextIndex >= len) break;
      const pos = positionAt(p, this.nextIndex, mode, o.section ?? 'verse');
      const swing = this.nextIndex % 2 === 1 ? stepDuration(p.bpm) * p.swing : 0;
      const time = this.nextTime + swing;
      schedulePosition(ctx, this.bus, p, pos, time, this.lastBass);
      this.events.push({ time, pos });
      this.advance(p);
    }
    if (this.events.length > 128) this.events.splice(0, this.events.length - 128);
    if (!loop && this.nextIndex >= len && ctx.currentTime >= this.nextTime) {
      const end = o.onEnd;
      this.stop(true);
      end?.(true);
    }
  }

  private advance(p: Project): void {
    this.nextTime += stepDuration(p.bpm);
    this.nextIndex++;
  }

  stop(silent = false): void {
    const was = this.playing;
    const o = this.opts;
    this.playing = false;
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    try { this.vocalSource?.stop(); } catch { /* not started */ }
    this.vocalSource = null;
    const bus = this.bus, beat = this.beatGain, vocal = this.vocalGain, voice = this.voice;
    if (this.ctx && (beat || vocal)) {
      const now = this.ctx.currentTime;
      for (const g of [beat, vocal]) {
        if (g) {
          g.gain.cancelScheduledValues(now);
          g.gain.setTargetAtTime(0, now, .008);
        }
      }
      setTimeout(() => {
        try { bus?.input.disconnect(); beat?.disconnect(); vocal?.disconnect(); } catch { /* ignore */ }
        voice?.dispose();
      }, 80);
    }
    this.bus = null; this.beatGain = null; this.vocalGain = null; this.voice = null;
    this.opts = null;
    this.events = [];
    this.counts = [];
    if (was && !silent) o?.onEnd?.(false);
    if (was) this.emit();
  }

  state(): TransportState {
    if (!this.playing || !this.ctx || !this.opts) return { playing: false, counting: false, count: 0, position: null, elapsed: 0, owner: '' };
    const now = this.ctx.currentTime;
    let position: Position | null = null;
    for (let i = this.events.length - 1; i >= 0; i--) {
      if (this.events[i].time <= now) { position = this.events[i].pos; break; }
    }
    let count = 0;
    for (const c of this.counts) if (c.time <= now) count = c.count;
    return {
      playing: true, counting: now < this.startTime, count,
      position, elapsed: now - this.startTime, owner: this.opts.owner ?? 'studio',
    };
  }

  get startAt(): number { return this.startTime; }
  get owner(): string { return this.playing ? this.opts?.owner ?? 'studio' : ''; }

  refreshMix(): void {
    if (this.ctx && this.bus && this.opts) updateMixBus(this.ctx, this.bus, this.opts.project);
  }
  setBalance(b: Balance): void {
    if (!this.ctx) return;
    this.beatGain?.gain.setTargetAtTime(b.beat, this.ctx.currentTime, .015);
    this.vocalGain?.gain.setTargetAtTime(b.vocal, this.ctx.currentTime, .015);
  }
  setVoice(mode: VoiceMode): void {
    if (!this.ctx || !this.opts || !this.vocalSource || !this.vocalGain) return;
    this.opts.voiceMode = mode;
    this.vocalSource.disconnect();
    this.voice?.dispose();
    this.voice = createVoiceChain(this.ctx, mode, this.opts.project.bpm, this.vocalGain);
    this.vocalSource.connect(this.voice.input);
  }

  enableCapture(): MediaStreamAudioDestinationNode {
    if (!this.ctx) throw new Error('Audio is not ready');
    if (!this.capture) {
      this.capture = this.ctx.createMediaStreamDestination();
      this.beatGain?.connect(this.capture);
      this.vocalGain?.connect(this.capture);
    }
    return this.capture;
  }
  disableCapture(): void {
    if (!this.capture) return;
    for (const g of [this.beatGain, this.vocalGain]) {
      try { g?.disconnect(this.capture); } catch { /* not connected */ }
    }
    for (const t of this.capture.stream.getTracks()) t.stop();
    this.capture = null;
  }

  async pad(project: Project, track: Parameters<typeof playSound>[2], notes: number[]): Promise<void> {
    const ctx = await this.ensure();
    const g = ctx.createGain();
    g.gain.value = .65 * Math.max(.15, project.mixer[track].volume);
    g.connect(this.master!);
    playSound(ctx, g, track, notes, project.genre, ctx.currentTime + .005);
    setTimeout(() => g.disconnect(), 2500);
  }
}

export function snapshot(p: Project): Project { return clone(p); }
