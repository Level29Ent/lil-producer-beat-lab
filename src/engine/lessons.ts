import {
  activeSteps, availableNotes, chordAt, createProject, emptyPattern, isAllowed, rhythmSteps, setHarmony, tapTempo,
  type Project, type Section, type Track,
} from './sequencer.ts';

export type LessonId = 'tempo' | 'counting' | 'drums' | 'bass' | 'melody' | 'song' | 'mixing';
export interface LessonState {
  project: Project;
  stage: number;
  heardTempos: number[];
  taps: number[];
  tapped: boolean;
  playedNotes: number[];
  playedChords: string[];
  songPlayed: boolean;
  muted: boolean;
  unmuted: boolean;
  soloed: boolean;
  unsoloed: boolean;
  volumeChanged: Track[];
}
export interface Check { label: string; done: boolean; }
export interface Lesson {
  id: LessonId;
  title: string;
  icon: string;
  badge: string;
  color: string;
  intro: string;
  stages: string[];
}

export const LESSONS: Lesson[] = [
  {
    id: 'tempo', title: 'BPM & Tempo', icon: '⏱️', badge: 'Tempo Tamer', color: '#ff6b8b',
    intro: 'BPM means beats per minute. A bigger number makes your music move faster!',
    stages: [
      'Listen to all four tempos: slow R&B (75), Hip-Hop bounce (92), Pop (115), and fast Trap (140).',
      'Move the tempo slider to 100 BPM.',
      'Tap the big Tap button at least four times, at a steady speed, to set your own tempo.',
    ],
  },
  {
    id: 'counting', title: '4/4 Bars & Counting', icon: '🔢', badge: 'Beat Counter', color: '#ffad4d',
    intro: 'Most songs count 1 - 2 - 3 - 4. Those four beats make one bar in 4/4 time. Each beat is split into four little boxes.',
    stages: [
      'Place quarter notes: one Hi-Hat on each main beat, 1, 2, 3, and 4.',
      'Now make eighth notes: put a Hi-Hat on every other box (8 notes).',
      'Make sixteenth notes: fill all 16 boxes with Hi-Hats.',
    ],
  },
  {
    id: 'drums', title: 'Drum Grooves', icon: '🥁', badge: 'Drum Captain', color: '#ffe066',
    intro: 'A drum groove is the heartbeat of a song. Kick is the low boom, snare is the crack, and hi-hat keeps time.',
    stages: [
      'Put the Kick on beats 1 and 3.',
      'Keep your kicks and put the Snare on beats 2 and 4.',
      'Add a bouncing Hi-Hat on at least the four main beats, plus a fast roll: three Hi-Hats in a row.',
    ],
  },
  {
    id: 'bass', title: '808 Basslines', icon: '🔊', badge: 'Bass Boss', color: '#4fe0c0',
    intro: 'An 808 is a deep, booming bass sound. Producers often line it up with the kick drum to make the beat feel strong.',
    stages: [
      'Add an 808 note wherever there is a Kick: steps 1, 9, and 11.',
      'Use at least two different 808 notes from the C-minor pentatonic scale. Keep every 808 lined up with a Kick.',
    ],
  },
  {
    id: 'melody', title: 'Scales, Melodies & Chords', icon: '🎹', badge: 'Melody Maker', color: '#55c8ff',
    intro: 'A scale is a family of notes that sound good together. A melody plays notes one after another. A chord plays several notes at once.',
    stages: [
      'Play three different C-minor pentatonic notes on the keyboard.',
      'Program a Synth melody with at least four notes, using three or more different pitches.',
      'Switch to C-major chords and place the C, Am, F, and G chords on the Piano track.',
    ],
  },
  {
    id: 'song', title: 'Song Sections', icon: '🎬', badge: 'Song Architect', color: '#a99bff',
    intro: 'The Intro welcomes listeners, the Verse tells the story, and the Hook is the catchy part everyone remembers.',
    stages: [
      'Build your song: add Intro, then Verse, then Hook.',
      'Press Play Full Song and listen from the Intro all the way to the end of the Hook.',
    ],
  },
  {
    id: 'mixing', title: 'Track Mixing', icon: '🎛️', badge: 'Mix Wizard', color: '#f58cf0',
    intro: 'Mixing means balancing sounds so every instrument can be heard. Mute silences a track. Solo lets you hear only that track.',
    stages: [
      'Mute the Hi-Hat, then turn it back on.',
      'Solo the 808 to listen closely, then turn Solo off.',
      'Change at least two track volumes. Keep drums, 808, and melody audible, with every volume between 20% and 90%.',
    ],
  },
];

export const TEMPO_PRESETS = [
  { bpm: 75, name: 'Slow R&B' },
  { bpm: 92, name: 'Hip-Hop Bounce' },
  { bpm: 115, name: 'Pop' },
  { bpm: 140, name: 'Trap' },
];

export function createLessonState(id: LessonId): LessonState {
  const p = createProject('hiphop');
  p.swing = 0;
  if (id === 'counting' || id === 'drums' || id === 'bass' || id === 'melody') {
    p.sections.verse = emptyPattern();
  }
  if (id === 'bass') {
    for (const s of [0, 8, 10]) p.sections.verse.kick[s] = [60];
    for (const s of [4, 12]) p.sections.verse.snare[s] = [60];
  }
  if (id === 'melody') {
    for (const s of [0, 8]) p.sections.verse.kick[s] = [60];
    for (const s of [4, 12]) p.sections.verse.snare[s] = [60];
  }
  if (id === 'song') p.arrangement = [];
  return {
    project: p, stage: 0, heardTempos: [], taps: [], tapped: false, playedNotes: [], playedChords: [],
    songPlayed: false, muted: false, unmuted: false, soloed: false, unsoloed: false, volumeChanged: [],
  };
}

const same = (a: number[], b: number[]) => a.length === b.length && a.every((v, i) => v === b[i]);
const includes = (a: number[], b: number[]) => b.every(v => a.includes(v));
export function hasRoll(steps: number[]): boolean {
  return steps.some(s => steps.includes(s + 1) && steps.includes(s + 2));
}

export function lessonChecks(id: LessonId, s: LessonState, stage = s.stage): Check[] {
  const p = s.project;
  const v = p.sections.verse;
  const c = (label: string, done: boolean): Check => ({ label, done });
  switch (id) {
    case 'tempo':
      if (stage === 0) return TEMPO_PRESETS.map(t => c(`Hear ${t.name}: ${t.bpm} BPM`, s.heardTempos.includes(t.bpm)));
      if (stage === 1) return [c('Set the tempo slider to 100 BPM', p.bpm === 100 && s.heardTempos.includes(100))];
      return [c('Tap a steady beat four times', s.tapped)];
    case 'counting': {
      const kind = (['quarter', 'eighth', 'sixteenth'] as const)[stage] ?? 'sixteenth';
      const target = rhythmSteps(kind);
      return [c(`${target.length} ${kind} notes in the right places`, same(activeSteps(v, 'hat'), target))];
    }
    case 'drums': {
      const kick = activeSteps(v, 'kick'), snare = activeSteps(v, 'snare'), hat = activeSteps(v, 'hat');
      const base = [c('Kick on beats 1 and 3', includes(kick, [0, 8]) && !includesAny(kick, [4, 12]))];
      if (stage === 0) return base;
      base.push(c('Snare on beats 2 and 4', same(snare, [4, 12])));
      if (stage === 1) return base;
      base.push(c('Hi-Hat on every main beat', includes(hat, [0, 4, 8, 12])));
      base.push(c('A Hi-Hat roll of three steps in a row', hasRoll(hat)));
      return base;
    }
    case 'bass': {
      const kicks = activeSteps(v, 'kick'), bass = activeSteps(v, 'bass');
      const locked = bass.length > 0 && bass.every(i => kicks.includes(i));
      const inScale = bass.every(i => isAllowed('bass', i, v.bass[i]!, 'minor'));
      const checks = [
        c('808 on every Kick', includes(bass, kicks)),
        c('Every 808 is locked to a Kick', locked),
        c('All 808 notes are in C-minor pentatonic', bass.length > 0 && p.harmony === 'minor' && inScale),
      ];
      if (stage === 0) return checks;
      const pitches = new Set(bass.flatMap(i => v.bass[i]!));
      checks.push(c('Use at least two different bass notes', pitches.size >= 2));
      return checks;
    }
    case 'melody': {
      if (stage === 0) return [c('Play three different keyboard notes', new Set(s.playedNotes).size >= 3)];
      if (stage === 1) {
        const steps = activeSteps(v, 'synth');
        const notes = steps.flatMap(i => v.synth[i]!);
        return [
          c('At least four Synth notes', steps.length >= 4),
          c('Three different pitches', new Set(notes).size >= 3),
          c('Every note is in C-minor pentatonic', steps.length > 0 && p.harmony === 'minor' && steps.every(i => isAllowed('synth', i, v.synth[i]!, 'minor'))),
        ];
      }
      return [0, 4, 8, 12].map(start => {
        const chord = chordAt(start);
        const found = activeSteps(v, 'piano').some(i => i >= start && i < start + 4 && same(v.piano[i]!, chord.notes));
        return c(`Piano plays ${chord.name} on beat ${start / 4 + 1}`, p.harmony === 'major' && found);
      });
    }
    case 'song': {
      const a = p.arrangement;
      const ordered = a.length >= 3 && a[0] === 'intro' && a.indexOf('verse') > 0 && a.lastIndexOf('hook') > a.indexOf('verse') &&
        (['intro', 'verse', 'hook'] as Section[]).every(x => a.includes(x));
      const filled = (['intro', 'verse', 'hook'] as Section[]).every(sec => Object.values(p.sections[sec]).some(row => row.some(Boolean)));
      const checks = [c('Arrangement goes Intro → Verse → Hook', ordered), c('Every section has music', filled)];
      if (stage === 0) return checks;
      return [...checks, c('Listen to the full song', s.songPlayed)];
    }
    case 'mixing': {
      if (stage === 0) return [c('Mute the Hi-Hat', s.muted), c('Unmute the Hi-Hat', s.unmuted)];
      if (stage === 1) return [c('Solo the 808', s.soloed), c('Turn Solo off', s.unsoloed)];
      const m = p.mixer;
      const drums = [m.kick, m.snare, m.hat];
      const main = [...drums, m.bass, m.piano, m.synth];
      return [
        c('Change two or more track volumes', new Set(s.volumeChanged).size >= 2),
        c('Drums, 808, Piano, and Synth are between 20% and 90%', main.every(x => x.volume >= .2 && x.volume <= .9)),
        c('No Mute or Solo hiding your mix', Object.values(m).every(x => !x.mute && !x.solo)),
      ];
    }
  }
}
function includesAny(a: number[], b: number[]) { return b.some(x => a.includes(x)); }

export function isLessonComplete(id: LessonId, s: LessonState): boolean {
  return s.stage >= LESSONS.find(l => l.id === id)!.stages.length;
}
/** Advance through every satisfied stage. Returns true if anything changed. */
export function advanceLesson(id: LessonId, s: LessonState): boolean {
  let changed = false;
  const lesson = LESSONS.find(l => l.id === id)!;
  while (s.stage < lesson.stages.length && lessonChecks(id, s).every(c => c.done)) {
    s.stage++;
    changed = true;
    if (id === 'melody' && s.stage === 2) {
      setHarmony(s.project, 'major');
      s.project.sections.verse.piano = Array(16).fill(null);
    }
  }
  return changed;
}

export function recordTap(s: LessonState, time: number): number | null {
  if (s.taps.length && time - s.taps[s.taps.length - 1] > 2000) s.taps = [];
  s.taps.push(time);
  if (s.taps.length > 6) s.taps.shift();
  const bpm = tapTempo(s.taps);
  if (bpm !== null) s.project.bpm = bpm;
  if (s.taps.length >= 4) {
    const gaps = s.taps.slice(1).map((t, i) => t - s.taps[i]);
    const avg = gaps.reduce((a, b) => a + b, 0) / gaps.length;
    if (gaps.every(g => g >= 375 && g <= 924 && Math.abs(g - avg) <= avg * .35)) s.tapped = true;
  }
  return bpm;
}

export function setLessonMute(s: LessonState, t: Track): void {
  const m = s.project.mixer[t];
  m.mute = !m.mute;
  if (t === 'hat') {
    if (m.mute) s.muted = true;
    else if (s.muted) s.unmuted = true;
  }
}
export function setLessonSolo(s: LessonState, t: Track): void {
  const m = s.project.mixer[t];
  m.solo = !m.solo;
  if (t === 'bass') {
    if (m.solo) s.soloed = true;
    else if (s.soloed) s.unsoloed = true;
  }
}
export function setLessonVolume(s: LessonState, t: Track, volume: number): void {
  const m = s.project.mixer[t];
  if (Math.abs(m.volume - volume) > .001) {
    m.volume = volume;
    if (!s.volumeChanged.includes(t)) s.volumeChanged.push(t);
  }
}

export function lessonTargets(id: LessonId, s: LessonState): { track: Track; steps: number[] }[] {
  switch (id) {
    case 'counting': return [{ track: 'hat', steps: rhythmSteps((['quarter', 'eighth', 'sixteenth'] as const)[s.stage] ?? 'sixteenth') }];
    case 'drums':
      return [
        { track: 'kick', steps: [0, 8] },
        ...(s.stage >= 1 ? [{ track: 'snare' as Track, steps: [4, 12] }] : []),
        ...(s.stage >= 2 ? [{ track: 'hat' as Track, steps: [0, 4, 8, 12, 13, 14] }] : []),
      ];
    case 'bass': return [{ track: 'bass', steps: [0, 8, 10] }];
    case 'melody':
      if (s.stage === 1) return [{ track: 'synth', steps: [0, 4, 8, 12] }];
      if (s.stage === 2) return [{ track: 'piano', steps: [0, 4, 8, 12] }];
      return [];
    default: return [];
  }
}

export function lessonTracks(id: LessonId): Track[] {
  switch (id) {
    case 'counting': return ['hat'];
    case 'drums': return ['kick', 'snare', 'hat'];
    case 'bass': return ['kick', 'snare', 'bass'];
    case 'melody': return ['piano', 'synth'];
    default: return ['kick', 'snare', 'hat', 'bass', 'piano', 'synth'];
  }
}

/** Fill only the current stage, as an optional guided demonstration. */
export function demonstrateStage(id: LessonId, s: LessonState): void {
  const p = s.project, v = p.sections.verse;
  if (id === 'counting' || id === 'drums') {
    for (const target of lessonTargets(id, s)) {
      if (id === 'counting' || target.track !== 'hat') v[target.track] = Array(16).fill(null);
      for (const i of target.steps) v[target.track][i] = [60];
    }
  } else if (id === 'bass') {
    v.bass = Array(16).fill(null);
    const notes = availableNotes('bass', 0, 'minor');
    [0, 8, 10].forEach((i, k) => { v.bass[i] = [s.stage === 0 ? notes[0] : notes[[0, 3, 2][k]]]; });
  } else if (id === 'melody') {
    const notes = availableNotes('synth', 0, 'minor');
    if (s.stage === 0) s.playedNotes = notes.slice(0, 3);
    if (s.stage === 1) [0, 4, 8, 12].forEach((i, k) => { v.synth[i] = [notes[k]]; });
    if (s.stage === 2) [0, 4, 8, 12].forEach(i => { v.piano[i] = [...chordAt(i).notes]; });
  } else if (id === 'song' && s.stage === 0) {
    p.arrangement = ['intro', 'verse', 'hook'];
  }
}
