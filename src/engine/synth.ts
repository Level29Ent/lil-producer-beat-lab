import { PACKS, TRACKS, midiHz, trackGain, type BonusSample, type Genre, type Project, type Track, type Position } from './sequencer.ts';

const noiseCache = new WeakMap<BaseAudioContext, AudioBuffer>();
function noise(ctx: BaseAudioContext): AudioBuffer {
  let b = noiseCache.get(ctx);
  if (!b) {
    b = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * 1.2), ctx.sampleRate);
    const d = b.getChannelData(0);
    let seed = 29;
    for (let i = 0; i < d.length; i++) {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      d[i] = seed / 2147483648 - 1;
    }
    noiseCache.set(ctx, b);
  }
  return b;
}

function envelope(ctx: BaseAudioContext, dest: AudioNode, time: number, peak: number, decay: number, attack = .003): GainNode {
  const g = ctx.createGain();
  g.gain.setValueAtTime(.0001, time);
  g.gain.linearRampToValueAtTime(Math.max(.0002, peak), time + attack);
  g.gain.exponentialRampToValueAtTime(.0001, time + decay);
  g.connect(dest);
  return g;
}

function tone(ctx: BaseAudioContext, dest: AudioNode, time: number, type: OscillatorType, freq: number, peak: number, decay: number,
  opts: { end?: number; glide?: number; detune?: number; attack?: number } = {}): void {
  const o = ctx.createOscillator();
  o.type = type;
  o.frequency.setValueAtTime(freq, time);
  if (opts.end) o.frequency.exponentialRampToValueAtTime(opts.end, time + (opts.glide ?? decay * .5));
  if (opts.detune) o.detune.setValueAtTime(opts.detune, time);
  const g = envelope(ctx, dest, time, peak, decay, opts.attack);
  o.connect(g);
  o.start(time);
  o.stop(time + decay + .03);
}

function hiss(ctx: BaseAudioContext, dest: AudioNode, time: number, type: BiquadFilterType, freq: number, peak: number, decay: number): void {
  const src = ctx.createBufferSource();
  src.buffer = noise(ctx);
  const f = ctx.createBiquadFilter();
  f.type = type;
  f.frequency.setValueAtTime(freq, time);
  const g = envelope(ctx, dest, time, peak, decay, .002);
  src.connect(f); f.connect(g);
  src.start(time);
  src.stop(time + decay + .03);
}

function filter(ctx: BaseAudioContext, dest: AudioNode, cutoff: number): BiquadFilterNode {
  const f = ctx.createBiquadFilter();
  f.type = 'lowpass';
  f.frequency.value = cutoff;
  f.Q.value = .7;
  f.connect(dest);
  return f;
}

export function playSound(ctx: BaseAudioContext, dest: AudioNode, track: Track, notes: number[], genre: Genre, time: number, previousBass?: number): void {
  const p = PACKS[genre];
  const t = Math.max(0, time);
  switch (track) {
    case 'kick': {
      const shaper = ctx.createWaveShaper();
      const curve = new Float32Array(1024);
      const drive = 1 + p.kick.drive;
      for (let i = 0; i < curve.length; i++) {
        const x = i / (curve.length - 1) * 2 - 1;
        curve[i] = Math.tanh(x * drive) / Math.tanh(drive);
      }
      shaper.curve = curve;
      shaper.connect(dest);
      tone(ctx, shaper, t, p.kick.type, p.kick.start, genre === 'retro' ? .25 : .8, p.kick.decay, { end: p.kick.end, glide: .09, attack: genre === 'rnb' ? .008 : .002 });
      break;
    }
    case 'snare':
      hiss(ctx, dest, t, 'bandpass', p.snare.filter, .75, p.snare.decay);
      tone(ctx, dest, t, 'triangle', p.snare.tone, .35, p.snare.decay * .7, { end: p.snare.tone * .7 });
      break;
    case 'clap':
      for (let i = 0; i < 3; i++) hiss(ctx, dest, t + i * .011, 'bandpass', p.clap.filter, .5, .025);
      hiss(ctx, dest, t + .033, 'bandpass', p.clap.filter, .65, p.clap.decay);
      break;
    case 'hat':
      hiss(ctx, dest, t, 'highpass', p.hat.filter, .32, p.hat.decay);
      break;
    case 'bass': {
      const f = filter(ctx, dest, p.bass.cutoff);
      for (const n of notes) {
        const hz = midiHz(n);
        const start = p.bass.glide ? (previousBass && previousBass !== n ? midiHz(previousBass) : hz * 1.5) : hz * 1.08;
        tone(ctx, f, t, p.bass.type, start, genre === 'retro' ? .18 : .55, p.bass.decay, { end: hz, glide: p.bass.glide || .025, attack: .006 });
        tone(ctx, f, t, 'sine', hz * 2, .08, p.bass.decay * .5);
      }
      break;
    }
    case 'piano': {
      const f = filter(ctx, dest, p.piano.cutoff);
      for (const n of notes) {
        const hz = midiHz(n);
        const v = (genre === 'retro' ? .07 : .16) / Math.sqrt(notes.length);
        tone(ctx, f, t, p.piano.type, hz, v, p.piano.decay, { attack: genre === 'rnb' ? .012 : .004 });
        tone(ctx, f, t, 'sine', hz * p.piano.ratio, v * .3, p.piano.decay * .4);
      }
      break;
    }
    case 'synth': {
      const f = filter(ctx, dest, p.synth.cutoff);
      for (const n of notes) {
        const hz = midiHz(n);
        const v = .11 / Math.sqrt(notes.length);
        tone(ctx, f, t, p.synth.type, hz, v, p.synth.decay, { detune: -p.synth.detune, attack: .015 });
        tone(ctx, f, t, p.synth.type, hz, v, p.synth.decay, { detune: p.synth.detune, attack: .015 });
      }
      break;
    }
    case 'fx': {
      const base = genre === 'trap' ? 900 : genre === 'rnb' ? 500 : 700;
      tone(ctx, dest, t, 'sine', base, .12, .35, { end: base * 2 });
      tone(ctx, dest, t + .08, 'sine', base * 1.5, .08, .4, { end: base * 2.25 });
      break;
    }
  }
}

export function playClick(ctx: BaseAudioContext, dest: AudioNode, time: number, accent = false): void {
  tone(ctx, dest, time, 'sine', accent ? 1320 : 880, .3, .09);
}

export function playBonus(ctx: BaseAudioContext, dest: AudioNode, sample: BonusSample, time: number, harmony: 'minor' | 'major' = 'minor'): void {
  const t = Math.max(0, time);
  switch (sample) {
    case 'bongo': tone(ctx, dest, t, 'sine', 260, .4, .22, { end: 180 }); break;
    case 'bell':
      tone(ctx, dest, t, 'sine', midiHz(84), .16, .8);
      tone(ctx, dest, t, 'sine', midiHz(91), .07, .5);
      break;
    case 'shaker': hiss(ctx, dest, t, 'bandpass', 6000, .3, .12); break;
    case 'zap': tone(ctx, dest, t, 'triangle', 1200, .16, .25, { end: 300 }); break;
    case 'wood': tone(ctx, dest, t, 'triangle', 520, .3, .1, { end: 390 }); break;
    case 'whistle': tone(ctx, dest, t, 'sine', midiHz(harmony === 'major' ? 79 : 79), .16, .4, { attack: .04 }); break;
  }
}

export interface MixBus { input: GainNode; tracks: Record<Track, GainNode>; }
export function createMixBus(ctx: BaseAudioContext, project: Project, dest: AudioNode): MixBus {
  const input = ctx.createGain();
  input.gain.value = .65;
  const limiter = ctx.createDynamicsCompressor();
  limiter.threshold.value = -12;
  limiter.knee.value = 12;
  limiter.ratio.value = 6;
  limiter.attack.value = .003;
  limiter.release.value = .2;
  input.connect(limiter);
  limiter.connect(dest);
  const tracks = {} as Record<Track, GainNode>;
  for (const t of TRACKS) {
    tracks[t] = ctx.createGain();
    tracks[t].gain.value = trackGain(project, t);
    tracks[t].connect(input);
  }
  return { input, tracks, };
}

export function updateMixBus(ctx: BaseAudioContext, bus: MixBus, project: Project): void {
  for (const t of TRACKS) bus.tracks[t].gain.setTargetAtTime(trackGain(project, t), ctx.currentTime, .015);
}

export function schedulePosition(ctx: BaseAudioContext, bus: MixBus, project: Project, pos: Position, time: number, lastBass?: { note?: number }): void {
  const pattern = project.sections[pos.section];
  const bonus = project.bonus?.[pos.section]?.[pos.step];
  if (bonus) playBonus(ctx, bus.tracks.fx, bonus, time, project.harmony);
  for (const t of TRACKS) {
    const notes = pattern[t][pos.step];
    if (notes) {
      playSound(ctx, bus.tracks[t], t, notes, project.genre, time, t === 'bass' ? lastBass?.note : undefined);
      if (t === 'bass' && lastBass) lastBass.note = notes[0];
    }
  }
}
