import { activeSteps, isAllowed, SECTIONS, TRACKS, type Project, type Section } from './sequencer.ts';
import type { ProgressStore } from './studioRoom.ts';
import type { Check } from './lessons.ts';

export interface Chapter {
  id: number; title: string; icon: string; story: string; reward: string;
  stars: number; coins: number;
}
export const CHAPTERS: Chapter[] = [
  { id: 1, title: 'Bedroom Beatmaker', icon: '🛏️', story: "Lil' Jester just got a brand-new beat machine! Build your first 4-bar groove with Kick, Snare, and Hi-Hat.", reward: 'Bedroom Studio Badge', stars: 2, coins: 50 },
  { id: 2, title: 'School Talent Show', icon: '🏫', story: 'The whole school is ready to hear your music! Add a scale-locked melody and nail a live Rhythm Drop performance.', reward: 'Talent Show Trophy', stars: 2, coins: 60 },
  { id: 3, title: 'Block Party Beat Battle', icon: '🎉', story: 'DJ Jingles invites you to a friendly beat battle at the block party. Get the crowd dancing more than DJ Jingles!', reward: 'Block Party Crown', stars: 3, coins: 75 },
  { id: 4, title: 'Level 29 Studio Session', icon: '🎙️', story: 'Welcome to the big studio! Layer a vocal hook, or use the practice vocal, and mix your tracks like a producer.', reward: 'Gold Plaque', stars: 3, coins: 90 },
  { id: 5, title: 'Stadium Headline Tour', icon: '🏟️', story: 'The stadium is full! Arrange your Intro, Verse, and Hook, then film your very own music video.', reward: 'Platinum Producer Trophy', stars: 5, coins: 150 },
];

export interface StoryEvidence {
  project: Project;
  section: Section;
  listenedBars: number;
  rhythmScore: number;
  rhythmFinished: boolean;
  battleFinished: boolean;
  vocal: boolean;
  mixerChanged: boolean;
  songPlayed: boolean;
  videoRecorded: boolean;
}
export function newEvidence(project: Project, section: Section): StoryEvidence {
  return { project, section, listenedBars: 0, rhythmScore: 0, rhythmFinished: false, battleFinished: false, vocal: false, mixerChanged: false, songPlayed: false, videoRecorded: false };
}

export const TALENT_TARGET = 300;

export function grooveQuality(p: Project, section: Section): number {
  const pat = p.sections[section];
  let q = 0;
  if (activeSteps(pat, 'kick').length >= 2) q += 20;
  if (activeSteps(pat, 'snare').length + activeSteps(pat, 'clap').length >= 2) q += 20;
  if (activeSteps(pat, 'hat').length >= 4) q += 20;
  if (activeSteps(pat, 'bass').length >= 1) q += 15;
  if (activeSteps(pat, 'synth').length + activeSteps(pat, 'piano').length >= 2) q += 15;
  if (new Set([...activeSteps(pat, 'kick'), ...activeSteps(pat, 'hat')]).size >= 6) q += 10;
  return q;
}
export function battleHype(e: StoryEvidence): { player: number; rival: number } {
  const quality = grooveQuality(e.project, e.section);
  const performance = Math.min(1, e.rhythmScore / 600);
  return { player: Math.round(quality * .55 + performance * 45), rival: 65 };
}

export function hasFullArrangement(p: Project): boolean {
  const a = p.arrangement;
  const i = a.indexOf('intro'), v = a.indexOf('verse'), h = a.indexOf('hook');
  return i >= 0 && v > i && h > v && SECTIONS.every(s => TRACKS.some(t => activeSteps(p.sections[s], t).length > 0));
}

export function chapterChecks(id: number, e: StoryEvidence): Check[] {
  const p = e.project, pat = p.sections[e.section];
  const c = (label: string, done: boolean) => ({ label, done });
  const drums = [
    c('Add at least 2 Kick hits', activeSteps(pat, 'kick').length >= 2),
    c('Add at least 2 Snare hits', activeSteps(pat, 'snare').length >= 2),
    c('Add at least 4 Hi-Hat hits', activeSteps(pat, 'hat').length >= 4),
  ];
  const melodySteps = activeSteps(pat, 'synth');
  const pianoSteps = activeSteps(pat, 'piano');
  const melody = [...melodySteps.map(i => ({ t: 'synth' as const, i })), ...pianoSteps.map(i => ({ t: 'piano' as const, i }))];
  const melodyOk = melody.length >= 3 && melody.every(m => isAllowed(m.t, m.i, pat[m.t][m.i]!, p.harmony));
  switch (id) {
    case 1: return [...drums, c('Play your groove for 4 bars', e.listenedBars >= 4)];
    case 2: return [
      c('Add at least 3 scale-locked melody or chord hits', melodyOk),
      c(`Finish Rhythm Drop with at least ${TALENT_TARGET} points`, e.rhythmFinished && e.rhythmScore >= TALENT_TARGET),
    ];
    case 3: {
      const h = battleHype(e);
      return [
        c('Build a groove with drums, bass, or melody (quality 60+)', grooveQuality(p, e.section) >= 60),
        c('Finish the friendly Rhythm Drop battle', e.battleFinished),
        c('Earn more crowd hype than DJ Jingles', e.battleFinished && h.player > h.rival),
      ];
    }
    case 4: return [
      c('Record a vocal hook or create a practice vocal', e.vocal),
      c('Adjust at least one track in the mixer', e.mixerChanged),
      c('Keep at least three tracks audible', TRACKS.filter(t => {
        const solo = TRACKS.some(k => p.mixer[k].solo);
        const m = p.mixer[t];
        return !m.mute && (!solo || m.solo) && m.volume > 0 && activeSteps(pat, t).length > 0;
      }).length >= 3),
    ];
    case 5: return [
      c('Arrange Intro → Verse → Hook', hasFullArrangement(p)),
      c('Play the full song arrangement', e.songPlayed),
      c('Record a music video in Music Video Studio', e.videoRecorded),
    ];
    default: return [c('Unknown chapter', false)];
  }
}

export function isChapterUnlocked(progress: ProgressStore, id: number): boolean {
  return id === 1 || progress.data.completedChapters.includes(id - 1);
}
export function canComplete(id: number, e: StoryEvidence): boolean {
  return id >= 1 && id <= 5 && chapterChecks(id, e).every(c => c.done);
}
export function completeChapter(progress: ProgressStore, id: number, e: StoryEvidence): boolean {
  if (!isChapterUnlocked(progress, id) || progress.data.completedChapters.includes(id) || !canComplete(id, e)) return false;
  const ch = CHAPTERS[id - 1];
  progress.data.completedChapters.push(id);
  progress.data.plaques.push(ch.reward);
  progress.award(ch.stars, ch.coins);
  return true;
}
