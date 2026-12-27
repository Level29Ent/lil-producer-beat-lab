export const TRACKS = ['kick', 'snare', 'clap', 'hat', 'bass', 'piano', 'synth', 'fx'] as const;
export type Track = typeof TRACKS[number];
export const SECTIONS = ['intro', 'verse', 'hook'] as const;
export type Section = typeof SECTIONS[number];
export const BASE_GENRES = ['hiphop', 'rnb', 'pop', 'trap'] as const;
export const GENRES = ['hiphop', 'rnb', 'pop', 'trap', 'retro', 'afro'] as const;
export type Genre = typeof GENRES[number];
export type Harmony = 'minor' | 'major';
export const STEPS = 16;
export const MIN_BPM = 65;
export const MAX_BPM = 160;
export type Cell = number[] | null;
export type Pattern = Record<Track, Cell[]>;
export interface Mix { volume: number; mute: boolean; solo: boolean; }
export const BONUS_SAMPLES = ['bongo', 'bell', 'shaker', 'zap', 'wood', 'whistle'] as const;
export type BonusSample = typeof BONUS_SAMPLES[number];

export interface Project {
  version: 1;
  name: string;
  genre: Genre;
  bpm: number;
  swing: number;
  harmony: Harmony;
  bars: number;
  sections: Record<Section, Pattern>;
  arrangement: Section[];
  mixer: Record<Track, Mix>;
  bonus: Record<Section, (BonusSample | null)[]>;
}

export const TRACK_INFO: Record<Track, { name: string; color: string; emoji: string; key: string }> = {
  kick: { name: 'Kick', color: '#ff6b8b', emoji: '🥁', key: 'a' },
  snare: { name: 'Snare', color: '#ffad4d', emoji: '💥', key: 's' },
  clap: { name: 'Clap', color: '#ffe066', emoji: '👏', key: 'd' },
  hat: { name: 'Hi-Hat', color: '#a6f06e', emoji: '✨', key: 'f' },
  bass: { name: '808', color: '#4fe0c0', emoji: '🔊', key: 'g' },
  piano: { name: 'Piano', color: '#55c8ff', emoji: '🎹', key: 'h' },
  synth: { name: 'Synth', color: '#a99bff', emoji: '🎵', key: 'j' },
  fx: { name: 'Fun FX', color: '#f58cf0', emoji: '🪄', key: 'k' },
};

export const SECTION_NAMES: Record<Section, string> = { intro: 'Intro', verse: 'Verse', hook: 'Hook' };
export const MAJOR_PROGRESSION = [
  { name: 'C', notes: [60, 64, 67] },
  { name: 'Am', notes: [57, 60, 64] },
  { name: 'F', notes: [53, 57, 60] },
  { name: 'G', notes: [55, 59, 62] },
];
export const MINOR_PENTATONIC = [0, 3, 5, 7, 10];

export const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));
export const clampBpm = (n: number) => clamp(Math.round(Number.isFinite(n) ? n : 92), MIN_BPM, MAX_BPM);
export const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T;
export const isMelodic = (t: Track) => t === 'bass' || t === 'piano' || t === 'synth';
export const midiHz = (m: number) => 440 * Math.pow(2, (m - 69) / 12);
const NAMES = ['C', 'C♯', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'A♭', 'A', 'B♭', 'B'];
export function noteName(m: number): string { return NAMES[((m % 12) + 12) % 12] + (Math.floor(m / 12) - 1); }

export function chordAt(step: number) { return MAJOR_PROGRESSION[Math.floor((((step % 16) + 16) % 16) / 4)]; }

/** Notes available for a track at a given step. Major-mode notes are chord tones, so every combination is consonant. */
export function availableNotes(track: Track, step: number, harmony: Harmony): number[] {
  if (!isMelodic(track)) return [60];
  if (harmony === 'minor') {
    const base = track === 'bass' ? 36 : track === 'piano' ? 60 : 72;
    return [...MINOR_PENTATONIC.map(n => base + n), base + 12];
  }
  const chord = chordAt(step).notes;
  if (track === 'bass') {
    const root = chord[0] - 24;
    return [root, root + (chord[2] - chord[0]), root + 12];
  }
  const lift = track === 'synth' ? 12 : 0;
  return [...chord.map(n => n + lift), chord[0] + 12 + lift];
}

export function defaultNotes(track: Track, step: number, harmony: Harmony): number[] {
  const notes = availableNotes(track, step, harmony);
  if (track === 'piano' && harmony === 'major') return [...chordAt(step).notes];
  if (track === 'piano') return [60, 63, 67];
  return [notes[0]];
}

export function isAllowed(track: Track, step: number, notes: number[], harmony: Harmony): boolean {
  if (!Array.isArray(notes) || notes.length === 0 || notes.length > 4) return false;
  const allowed = availableNotes(track, step, harmony);
  return notes.every(n => Number.isInteger(n) && allowed.includes(n));
}

export function emptyPattern(): Pattern {
  return Object.fromEntries(TRACKS.map(t => [t, Array(STEPS).fill(null)])) as unknown as Pattern;
}

export interface GenrePack {
  id: Genre; name: string; description: string; bpm: number; swing: number; color: string;
  kick: { start: number; end: number; decay: number; type: OscillatorType; drive: number };
  snare: { tone: number; filter: number; decay: number };
  clap: { filter: number; decay: number };
  hat: { filter: number; decay: number };
  bass: { type: OscillatorType; decay: number; glide: number; cutoff: number };
  piano: { type: OscillatorType; decay: number; cutoff: number; ratio: number };
  synth: { type: OscillatorType; decay: number; cutoff: number; detune: number };
}
export const PACKS: Record<Genre, GenrePack> = {
  hiphop: {
    id: 'hiphop', name: 'Hip-Hop', description: 'Boom-bap punch', bpm: 92, swing: 0.18, color: '#ffad4d',
    kick: { start: 155, end: 49, decay: .34, type: 'sine', drive: 2.2 },
    snare: { tone: 185, filter: 1800, decay: .19 }, clap: { filter: 1300, decay: .18 },
    hat: { filter: 6500, decay: .055 },
    bass: { type: 'sine', decay: .65, glide: 0, cutoff: 650 },
    piano: { type: 'triangle', decay: .65, cutoff: 1800, ratio: 2 },
    synth: { type: 'square', decay: .32, cutoff: 1400, detune: 4 },
  },
  rnb: {
    id: 'rnb', name: 'R&B', description: 'Warm electric keys & silky kick', bpm: 75, swing: .12, color: '#f58cf0',
    kick: { start: 110, end: 45, decay: .48, type: 'sine', drive: .5 },
    snare: { tone: 210, filter: 1200, decay: .14 }, clap: { filter: 1000, decay: .22 },
    hat: { filter: 5200, decay: .07 },
    bass: { type: 'triangle', decay: .9, glide: .04, cutoff: 420 },
    piano: { type: 'sine', decay: 1.25, cutoff: 2400, ratio: 3 },
    synth: { type: 'triangle', decay: .8, cutoff: 1100, detune: 7 },
  },
  pop: {
    id: 'pop', name: 'Pop', description: 'Bright clap & glossy synth', bpm: 115, swing: 0, color: '#55c8ff',
    kick: { start: 180, end: 55, decay: .28, type: 'sine', drive: 1.2 },
    snare: { tone: 240, filter: 3000, decay: .16 }, clap: { filter: 2200, decay: .26 },
    hat: { filter: 8500, decay: .08 },
    bass: { type: 'triangle', decay: .45, glide: 0, cutoff: 900 },
    piano: { type: 'triangle', decay: .8, cutoff: 4200, ratio: 2 },
    synth: { type: 'sawtooth', decay: .5, cutoff: 3800, detune: 12 },
  },
  trap: {
    id: 'trap', name: 'Trap', description: 'Booming 808 glide & crisp hats', bpm: 140, swing: 0, color: '#a6f06e',
    kick: { start: 200, end: 52, decay: .25, type: 'sine', drive: 3 },
    snare: { tone: 220, filter: 2600, decay: .13 }, clap: { filter: 1700, decay: .2 },
    hat: { filter: 9500, decay: .035 },
    bass: { type: 'sine', decay: 1.1, glide: .12, cutoff: 1200 },
    piano: { type: 'sine', decay: .7, cutoff: 3000, ratio: 2 },
    synth: { type: 'sawtooth', decay: .38, cutoff: 2200, detune: 9 },
  },
  retro: {
    id: 'retro', name: 'Retro 8-Bit Arcade', description: 'Bouncy pixel-game chiptune', bpm: 128, swing: 0, color: '#8ffcff',
    kick: { start: 240, end: 60, decay: .2, type: 'square', drive: 1 },
    snare: { tone: 320, filter: 3500, decay: .1 }, clap: { filter: 2800, decay: .12 },
    hat: { filter: 7000, decay: .03 },
    bass: { type: 'square', decay: .3, glide: 0, cutoff: 1000 },
    piano: { type: 'square', decay: .35, cutoff: 2500, ratio: 2 },
    synth: { type: 'square', decay: .25, cutoff: 5000, detune: 0 },
  },
  afro: {
    id: 'afro', name: 'Afro-Bounce', description: 'Warm log drums & sunny keys', bpm: 105, swing: .22, color: '#ffd166',
    kick: { start: 135, end: 58, decay: .38, type: 'triangle', drive: 1.4 },
    snare: { tone: 280, filter: 1500, decay: .12 }, clap: { filter: 1500, decay: .16 },
    hat: { filter: 6000, decay: .09 },
    bass: { type: 'sine', decay: .5, glide: .07, cutoff: 800 },
    piano: { type: 'sine', decay: .55, cutoff: 2800, ratio: 4 },
    synth: { type: 'triangle', decay: .3, cutoff: 2600, detune: 3 },
  },
};

function put(p: Pattern, t: Track, steps: number[], harmony: Harmony = 'minor') {
  steps.forEach((s, i) => {
    const notes = availableNotes(t, s, harmony);
    if (t === 'synth') p[t][s] = [notes[[0, 2, 3, 1, 4, 2, 1, 3][i % 8] % notes.length]];
    else if (t === 'bass' && harmony === 'minor') p[t][s] = [notes[[0, 0, 3, 2, 4][i % 5]]];
    else p[t][s] = defaultNotes(t, s, harmony);
  });
}

export function createProject(genre: Genre = 'hiphop'): Project {
  const pack = PACKS[genre];
  const hook = emptyPattern();
  const kicks: Record<Genre, number[]> = {
    hiphop: [0, 7, 8, 10], rnb: [0, 6, 8, 11], pop: [0, 4, 8, 12], trap: [0, 3, 8, 10, 14], retro: [0, 4, 8, 10, 12], afro: [0, 3, 6, 10, 12],
  };
  const hats: Record<Genre, number[]> = {
    hiphop: [0, 2, 4, 6, 8, 10, 12, 14], rnb: [0, 2, 4, 7, 8, 10, 12, 15],
    pop: [0, 2, 4, 6, 8, 10, 12, 14, 15], trap: [0, 2, 4, 6, 7, 8, 10, 12, 13, 14, 15], retro: [0, 2, 4, 6, 8, 10, 12, 14], afro: [0, 2, 3, 6, 8, 10, 11, 14],
  };
  put(hook, 'kick', kicks[genre]);
  put(hook, 'snare', genre === 'trap' ? [8] : [4, 12]);
  put(hook, 'clap', genre === 'hiphop' ? [12] : [4, 12]);
  put(hook, 'hat', hats[genre]);
  put(hook, 'bass', kicks[genre].filter((_, i) => i % 2 === 0 || genre === 'trap'));
  put(hook, 'piano', [0, 4, 8, 12]);
  put(hook, 'synth', [0, 3, 6, 8, 10, 14]);
  put(hook, 'fx', [15]);
  const intro = emptyPattern();
  intro.piano = clone(hook.piano);
  intro.synth = clone(hook.synth);
  put(intro, 'hat', [0, 4, 8, 12]);
  put(intro, 'fx', [0]);
  const verse = clone(hook);
  verse.synth = Array(STEPS).fill(null);
  verse.fx = Array(STEPS).fill(null);
  verse.clap = Array(STEPS).fill(null);
  const volumes: Record<Track, number> = { kick: .85, snare: .7, clap: .6, hat: .5, bass: .75, piano: .6, synth: .5, fx: .4 };
  return {
    version: 1, name: 'My First Beat', genre, bpm: pack.bpm, swing: pack.swing, harmony: 'minor', bars: 1,
    sections: { intro, verse, hook }, arrangement: ['intro', 'verse', 'hook'],
    bonus: { intro: Array(16).fill(null), verse: Array(16).fill(null), hook: Array(16).fill(null) },
    mixer: Object.fromEntries(TRACKS.map(t => [t, { volume: volumes[t], mute: false, solo: false }])) as Record<Track, Mix>,
  };
}

export function setStep(p: Pattern, t: Track, step: number, notes: Cell): void {
  if (!Number.isInteger(step) || step < 0 || step >= STEPS) throw new RangeError('Step must be 0–15');
  p[t][step] = notes && notes.length ? [...notes] : null;
}
export function toggleStep(project: Project, section: Section, t: Track, step: number, notes?: number[]): boolean {
  const p = project.sections[section];
  if (p[t][step]) { setStep(p, t, step, null); return false; }
  const value = notes ?? defaultNotes(t, step, project.harmony);
  if (!isAllowed(t, step, value, project.harmony)) throw new Error('Note is outside the selected scale');
  setStep(p, t, step, value);
  return true;
}

export function remapNotes(track: Track, step: number, notes: number[], from: Harmony, to: Harmony): number[] {
  if (!isMelodic(track)) return [60];
  if (track === 'piano' && notes.length > 1) return defaultNotes(track, step, to);
  const old = availableNotes(track, step, from);
  const next = availableNotes(track, step, to);
  return [...new Set(notes.map(n => {
    const i = Math.max(0, old.indexOf(n));
    return next[Math.min(next.length - 1, Math.round(i * (next.length - 1) / Math.max(1, old.length - 1)))];
  }))];
}

export function setHarmony(project: Project, harmony: Harmony): void {
  if (project.harmony === harmony) return;
  for (const s of SECTIONS) for (const t of TRACKS) {
    project.sections[s][t] = project.sections[s][t].map((c, i) => c ? remapNotes(t, i, c, project.harmony, harmony) : null);
  }
  project.harmony = harmony;
}

export function activeSteps(p: Pattern, t: Track): number[] {
  return p[t].flatMap((c, i) => c ? [i] : []);
}
export function trackGain(project: Project, t: Track): number {
  const m = project.mixer[t];
  const anySolo = TRACKS.some(k => project.mixer[k].solo);
  if (m.mute || (anySolo && !m.solo)) return 0;
  return m.volume;
}
export const stepDuration = (bpm: number) => 60 / clampBpm(bpm) / 4;
export function stepOffset(index: number, bpm: number, swing = 0): number {
  const d = stepDuration(bpm);
  return index * d + (index % 2 === 1 ? d * clamp(swing, 0, .6) : 0);
}
export const barDuration = (bpm: number) => stepDuration(bpm) * 16;

export interface Position { index: number; step: number; section: Section; slot: number; bar: number; }
export type PlayMode = 'loop' | 'song';
export function timelineLength(p: Project, mode: PlayMode): number {
  return mode === 'song' ? Math.max(1, p.arrangement.length) * p.bars * STEPS : STEPS;
}
export function positionAt(p: Project, index: number, mode: PlayMode, section: Section): Position {
  const len = timelineLength(p, mode);
  const i = ((Math.floor(index) % len) + len) % len;
  if (mode === 'loop' || p.arrangement.length === 0) return { index: i, step: i % 16, section, slot: 0, bar: 0 };
  const bar = Math.floor(i / 16);
  const slot = Math.floor(bar / p.bars);
  return { index: i, step: i % 16, section: p.arrangement[slot], slot, bar };
}

export function tapTempo(taps: number[]): number | null {
  const recent = taps.slice(-6);
  if (recent.length < 2) return null;
  const intervals: number[] = [];
  for (let i = 1; i < recent.length; i++) {
    const d = recent[i] - recent[i - 1];
    if (d > 0) intervals.push(d);
  }
  if (!intervals.length) return null;
  return clampBpm(60000 / (intervals.reduce((a, b) => a + b, 0) / intervals.length));
}

export function rhythmSteps(kind: 'quarter' | 'eighth' | 'sixteenth'): number[] {
  const gap = kind === 'quarter' ? 4 : kind === 'eighth' ? 2 : 1;
  return Array.from({ length: 16 }, (_, i) => i).filter(i => i % gap === 0);
}

function isObj(v: unknown): v is Record<string, any> { return typeof v === 'object' && v !== null && !Array.isArray(v); }

/** Validate stored data before trusting it. */
export function sanitizeProject(v: unknown): Project {
  if (!isObj(v) || v.version !== 1 || !GENRES.includes(v.genre) || !isObj(v.sections)) throw new Error('Invalid saved beat');
  const base = createProject(v.genre);
  const harmony: Harmony = v.harmony === 'major' ? 'major' : 'minor';
  base.harmony = harmony;
  base.name = typeof v.name === 'string' ? v.name.slice(0, 40) : base.name;
  base.bpm = clampBpm(typeof v.bpm === 'number' ? v.bpm : base.bpm);
  base.swing = typeof v.swing === 'number' && Number.isFinite(v.swing) ? clamp(v.swing, 0, .6) : 0;
  base.bars = [1, 2, 4].includes(v.bars) ? v.bars : 1;
  for (const s of SECTIONS) {
    const src = v.sections[s];
    if (!isObj(src)) throw new Error('Invalid saved section');
    for (const t of TRACKS) {
      const row = src[t];
      if (!Array.isArray(row) || row.length !== 16) throw new Error('Invalid saved track');
      base.sections[s][t] = row.map((c: unknown, i: number) => {
        if (c === null) return null;
        if (!Array.isArray(c) || !isAllowed(t, i, c, harmony)) throw new Error('Invalid saved note');
        return [...c];
      });
    }
  }
  if (!Array.isArray(v.arrangement) || v.arrangement.length > 12 || !v.arrangement.every((s: unknown) => SECTIONS.includes(s as Section))) throw new Error('Invalid arrangement');
  base.arrangement = [...v.arrangement];
  if (isObj(v.bonus)) for (const s of SECTIONS) {
    const row = v.bonus[s];
    if (Array.isArray(row) && row.length === 16) base.bonus[s] = row.map((b: unknown) => BONUS_SAMPLES.includes(b as BonusSample) ? b as BonusSample : null);
  }
  if (isObj(v.mixer)) for (const t of TRACKS) {
    const m = v.mixer[t];
    if (isObj(m)) base.mixer[t] = {
      volume: typeof m.volume === 'number' && Number.isFinite(m.volume) ? clamp(m.volume, 0, 1) : base.mixer[t].volume,
      mute: m.mute === true, solo: m.solo === true,
    };
  }
  return base;
}
