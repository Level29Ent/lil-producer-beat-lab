import { activeSteps, barDuration, stepOffset, type Project, type Section, type Track } from './sequencer.ts';

export type Lane = 0 | 1 | 2 | 3;
export const LANES: { name: string; track: Track; color: string; key: string }[] = [
  { name: 'Kick', track: 'kick', color: '#ff6b8b', key: 'd' },
  { name: 'Snare', track: 'snare', color: '#ffad4d', key: 'f' },
  { name: 'Hi-Hat', track: 'hat', color: '#a6f06e', key: 'j' },
  { name: 'Melody', track: 'synth', color: '#55c8ff', key: 'k' },
];
export type Judgment = 'Perfect' | 'Great' | 'Good' | 'Miss';
export const WINDOWS = { Perfect: .075, Great: .14, Good: .22 } as const;

export interface RhythmNote {
  id: number; lane: Lane; time: number; step: number; bar: number;
  track: Track; notes: number[]; result?: Judgment;
}

export function generateChart(project: Project, section: Section, bars = 4): RhythmNote[] {
  const p = project.sections[section];
  const chart: RhythmNote[] = [];
  const barLen = barDuration(project.bpm);
  for (let bar = 0; bar < bars; bar++) {
    const candidates: Omit<RhythmNote, 'id'>[] = [];
    for (let step = 0; step < 16; step++) {
      const time = bar * barLen + stepOffset(step, project.bpm, project.swing);
      const add = (lane: Lane, track: Track) => {
        const notes = p[track][step];
        if (notes) candidates.push({ lane, time, step, bar, track, notes: [...notes] });
      };
      add(0, 'kick');
      if (p.snare[step]) add(1, 'snare'); else add(1, 'clap');
      add(2, 'hat');
      if (p.synth[step]) add(3, 'synth'); else if (p.piano[step]) add(3, 'piano'); else add(3, 'bass');
    }
    // Keep the game comfortable for young children: at most one note per eighth-note pair,
    // while preserving the actual timing of the user's beat.
    let lastStep = -10;
    const priority = (n: Omit<RhythmNote, 'id'>) => n.lane === 0 ? 0 : n.lane === 1 ? 1 : n.lane === 3 ? 2 : 3;
    for (let step = 0; step < 16; step++) {
      const at = candidates.filter(c => c.step === step);
      if (!at.length || step - lastStep < 2) continue;
      at.sort((a, b) => priority(a) - priority(b));
      // Rotate among simultaneous hits so every active lane appears.
      const choice = at[(bar + Math.floor(step / 2)) % at.length];
      chart.push({ ...choice, id: chart.length });
      lastStep = step;
    }
  }
  return chart;
}

export function judgeTiming(delta: number): Judgment {
  const d = Math.abs(delta);
  if (d <= WINDOWS.Perfect + 1e-9) return 'Perfect';
  if (d <= WINDOWS.Great + 1e-9) return 'Great';
  if (d <= WINDOWS.Good + 1e-9) return 'Good';
  return 'Miss';
}

export class RhythmGame {
  notes: RhythmNote[];
  score = 0;
  streak = 0;
  bestStreak = 0;
  hype = 0;
  counts: Record<Judgment, number> = { Perfect: 0, Great: 0, Good: 0, Miss: 0 };
  last: Judgment | null = null;
  duration: number;

  constructor(notes: RhythmNote[], duration: number) {
    this.notes = notes.map(n => ({ ...n }));
    this.duration = duration;
  }
  get multiplier(): number { return Math.min(4, 1 + Math.floor(this.streak / 4)); }
  get hits(): number { return this.counts.Perfect + this.counts.Great + this.counts.Good; }

  hit(lane: Lane, time: number): Judgment | null {
    let best: RhythmNote | null = null;
    let distance = Infinity;
    for (const n of this.notes) {
      if (n.result || n.lane !== lane) continue;
      const d = Math.abs(n.time - time);
      if (d < distance) { distance = d; best = n; }
    }
    if (!best || distance > WINDOWS.Good + 1e-9) {
      this.streak = 0;
      this.hype = Math.max(0, this.hype - 3);
      return null;
    }
    const result = judgeTiming(time - best.time);
    const points = result === 'Perfect' ? 100 : result === 'Great' ? 70 : 40;
    this.score += points * this.multiplier;
    best.result = result;
    this.counts[result]++;
    this.streak++;
    this.bestStreak = Math.max(this.bestStreak, this.streak);
    this.hype = Math.min(100, this.hype + (result === 'Perfect' ? 12 : result === 'Great' ? 9 : 5));
    this.last = result;
    return result;
  }

  update(time: number): number {
    let missed = 0;
    for (const n of this.notes) {
      if (!n.result && time - n.time > WINDOWS.Good + 1e-9) {
        n.result = 'Miss';
        this.counts.Miss++;
        this.streak = 0;
        this.hype = Math.max(0, this.hype - 8);
        this.last = 'Miss';
        missed++;
      }
    }
    return missed;
  }
  get finished(): boolean { return this.notes.every(n => !!n.result); }
  get accuracy(): number {
    if (!this.notes.length) return 0;
    return (this.counts.Perfect + this.counts.Great * .7 + this.counts.Good * .4) / this.notes.length;
  }
}

export function chartHasNotes(project: Project, section: Section): boolean {
  return (['kick', 'snare', 'clap', 'hat', 'synth', 'piano', 'bass'] as Track[]).some(t => activeSteps(project.sections[section], t).length > 0);
}
