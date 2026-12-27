import './style.css';
import {
  TRACKS, TRACK_INFO, SECTIONS, SECTION_NAMES, GENRES, PACKS, activeSteps, availableNotes, chordAt, clampBpm,
  clone, createProject, defaultNotes, emptyPattern, isAllowed, isMelodic, noteName, setHarmony, tapTempo,
  toggleStep, barDuration, type Genre, type PlayMode, type Project, type Section, type Track, type BonusSample,
} from './engine/sequencer.ts';
import { Transport, type VocalTake, type Balance } from './engine/transport.ts';
import { VocalRecorder, createPracticeTake, micErrorMessage } from './engine/recorder.ts';
import { VOICE_MODES, type VoiceMode } from './engine/voice.ts';
import { arrangementDuration, contentDuration, downloadBlob, exportWAV } from './engine/wavExport.ts';
import { deviceStore, readJSON } from './engine/storage.ts';
import { ProjectStore } from './engine/projects.ts';
import {
  LESSONS, TEMPO_PRESETS, advanceLesson, createLessonState, demonstrateStage, isLessonComplete, lessonChecks,
  lessonTargets, lessonTracks, recordTap, setLessonMute, setLessonSolo, setLessonVolume, type LessonId, type LessonState,
} from './engine/lessons.ts';
import {
  HAIRSTYLES, SHOP, SKIN_TONES, WEAR_SLOTS, ProgressStore, type CharacterId,
} from './engine/studioRoom.ts';
import { CHARACTERS, CHARACTER_IDS, rivalFor } from './engine/characters.ts';
import { avatarImage, crewLook, drawJester, playerLook, type Look } from './engine/avatar.ts';
import {
  CHAPTERS, TALENT_TARGET, battleHype, canComplete, chapterChecks, completeChapter, isChapterUnlocked, newEvidence,
  type StoryEvidence,
} from './engine/storyMode.ts';
import { LANES, RhythmGame, generateChart, type Lane } from './engine/rhythmDrop.ts';
import {
  CameraController, StageRecorder, THEMES, drawStage, formatTimer, stageState, videoExtension, type StageTheme,
} from './engine/musicVideo.ts';
import {
  BUILDINGS, CRATES, WORLD, BeatTown, TownStore, buildingAtDoor, buildingAtPoint, nearbyNPC, type BuildingId,
} from './engine/beatTown.ts';
import { playBonus } from './engine/synth.ts';
import { ParentGate, PUBLISHER } from './engine/parentGate.ts';
import {
  EMOTES, FriendJam, botScore, isValidRoomCode, normalizeRoomCode, type JamMode,
} from './engine/friendJam.ts';
import { checksHTML, esc, gridHTML, mixerHTML, rangeHTML, sectionTabs } from './ui-common.ts';

type View = 'town' | 'studio' | 'school' | 'vocal' | 'video' | 'locker' | 'room' | 'story' | 'rhythm' | 'friends';
const store = deviceStore();
const projects = new ProjectStore(store);
const progress = new ProgressStore(store);
const townStore = new TownStore(store);
const town = new BeatTown(townStore, progress);
const transport = new Transport();
const recorder = new VocalRecorder();
const camera = new CameraController();
const stageRecorder = new StageRecorder();
const gate = new ParentGate();

let project: Project = projects.loadDraft() ?? createProject();
let view: View = 'town';
let section: Section = 'hook';
let songMode = false;
let selectedTrack: Track = 'kick';
let brush: number | 'chord' | null = null;
let bonusBrush: BonusSample | null = null;
let lessonId: LessonId = 'tempo';
let lesson: LessonState = createLessonState(lessonId);
let lessonSection: Section = 'verse';
let lessonUsedHelp = false;
let vocal: VocalTake | null = null;
let voiceMode: VoiceMode = 'clean';
let balance: Balance = { beat: .8, vocal: 1 };
let vocalStatus = 'idle';
let vocalMessage = 'Your microphone turns on only when you press Record.';
let vocalBars = 4;
let recordToken = 0;
let videoAudio: 'beat' | 'vocal' = 'beat';
let theme: StageTheme = 'neon';
let videoStatus: 'idle' | 'count' | 'recording' | 'saving' = 'idle';
let videoMessage = 'Stage Avatar mode is on. Turn on your camera whenever you want to star in the video!';
let videoBlob: Blob | null = null;
let videoURL = '';
let videoStarted = 0;
let videoToken = 0;
let chapter = Math.min(5, progress.data.completedChapters.length + 1);
let story: StoryEvidence = loadStory();
let rhythm: RhythmGame | null = null;
let rhythmKind: 'free' | 'talent' | 'battle' | 'duel' = 'free';
let rhythmRunning = false;
let rhythmResult = '';
let rhythmProject: Project = project;
let rhythmSection: Section = section;
let rhythmDuelPlayer = '';
let jamMode: JamMode = 'coop';
let jamSection: Section = 'hook';
let joinCode = '';
let friendMessage = '';
let lastFriendRender = 0;
let exporting = false;
let toastTimer: ReturnType<typeof setTimeout> | undefined;
let saveTimer: ReturnType<typeof setTimeout> | undefined;
let studioTaps: number[] = [];
let townPrompt: { type: 'door' | 'npc'; id: string } | null = null;
let particles: { x: number; y: number; vx: number; vy: number; life: number; color: string }[] = [];
let skate = true;
let lastFrame = performance.now();
let lastStepKey = '';
let countedBars = new Set<number>();
let lessonSongCompleted = false;
let parentPage: 'privacy' | 'support' | null = null;

const emotes = new Map<string, { text: string; until: number }>();
const jam = new FriendJam({
  change: () => {
    if (view === 'friends' || view === 'town') {
      if (jam.active && transport.owner === 'friends') transport.refreshMix();
      // Avoid replacing a grid while the user is interacting more than necessary.
      clearTimeout(lastFriendRender);
      lastFriendRender = window.setTimeout(() => { if (view === 'friends') render(); }, 0);
    }
  },
  emote: (id, text) => {
    emotes.set(id, { text, until: Date.now() + 2500 });
    showEmote(id, text);
  },
  notice: msg => { friendMessage = msg; toast(msg); },
});

function loadStory(): StoryEvidence {
  const p = projects.loadDraft() ?? createProject();
  const e = newEvidence(p, 'hook');
  const raw = readJSON(store, 'lilproducer.story.v1') as Partial<StoryEvidence> | null;
  if (raw && typeof raw === 'object') {
    e.listenedBars = Number(raw.listenedBars) || 0;
    e.rhythmScore = Number(raw.rhythmScore) || 0;
    e.rhythmFinished = raw.rhythmFinished === true;
    e.battleFinished = raw.battleFinished === true;
    e.vocal = raw.vocal === true;
    e.mixerChanged = raw.mixerChanged === true;
    e.songPlayed = raw.songPlayed === true;
    e.videoRecorded = raw.videoRecorded === true;
  }
  return e;
}
function evidence(): StoryEvidence {
  story.project = project;
  story.section = section;
  return story;
}
function persistStory(): void {
  try {
    const { project: _p, section: _s, ...rest } = story;
    store.setItem('lilproducer.story.v1', JSON.stringify(rest));
  } catch { /* ignore */ }
}
function changed(): void {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => projects.saveDraft(project), 250);
  transport.refreshMix();
}
function toast(message: string): void {
  const el = document.getElementById('toast');
  if (!el) return;
  el.textContent = message;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 3200);
}
const $ = <T extends HTMLElement = HTMLElement>(sel: string): T | null => document.querySelector(sel) as T | null;
const ch = () => CHARACTERS[progress.data.selectedCharacter];
const mode = (): PlayMode => songMode ? 'song' : 'loop';

function guide(text?: string): string {
  const c = ch();
  return `<div class="guide">${avatarImage(playerLook(progress), 'guide-avatar')}<div><strong>${esc(c.name)}</strong><p>${esc(text ?? c.quote)}</p></div><button class="ghost small" data-act="go" data-view="locker">Change Jester</button></div>`;
}
function wallet(): string {
  return `<div class="wallet"><span title="Stars">⭐ ${progress.data.stars}</span><span title="Studio Coins">🪙 ${progress.data.coins}</span></div>`;
}
function updateWallet(): void { document.querySelectorAll('.wallet').forEach(el => { el.outerHTML = wallet(); }); }
const GROUPS: Record<string, View[]> = {
  town: ['town'], studio: ['studio', 'school'], stage: ['vocal', 'video'],
  shop: ['locker', 'room'], plaza: ['story', 'rhythm'], friends: ['friends'],
};
const VIEW_NAMES: Record<View, string> = {
  town: 'Beat Town', studio: 'Beat Studio', school: 'Beat School', vocal: 'Vocal Booth', video: 'Music Video Studio',
  locker: 'Jester Locker', room: 'My Studio', story: 'Story Mode', rhythm: 'Rhythm Drop', friends: 'Friend Jam',
};

function render(): void {
  const app = document.getElementById('app')!;
  const scroll = window.scrollY;
  document.body.dataset.skin = progress.data.skin;
  const quick = [
    ['town', '🗺️', 'Beat Town'], ['studio', '🎹', 'Studio'], ['stage', '🎬', 'Stage'],
    ['shop', '🛍️', 'Drip Shop'], ['plaza', '🏟️', 'Plaza'], ['friends', '🤝', 'Friends'],
  ];
  const group = Object.entries(GROUPS).find(([, vs]) => vs.includes(view));
  let content = '';
  switch (view) {
    case 'town': content = townHTML(); break;
    case 'studio': content = studioHTML(); break;
    case 'school': content = schoolHTML(); break;
    case 'vocal': content = vocalHTML(); break;
    case 'video': content = videoHTML(); break;
    case 'locker': content = lockerHTML(); break;
    case 'room': content = roomHTML(); break;
    case 'story': content = storyHTML(); break;
    case 'rhythm': content = rhythmHTML(); break;
    case 'friends': content = friendsHTML(); break;
  }
  const previousStage = document.getElementById('stage-canvas');
  const previousVideo = document.getElementById('video-result');
  app.innerHTML = `
    <header class="topbar">
      <button class="brand" data-act="go" data-view="town" aria-label="Lil' Producer home"><img src="./icon-192.png" alt=""><span>Lil' Producer <small>BEAT LAB</small></span></button>
      ${wallet()}
      <button class="parents" data-act="parents">🔒 Parents</button>
    </header>
    <nav class="quickbar" aria-label="Quick-jump map">
      ${quick.map(([id, icon, name]) => `<button class="${group?.[0] === id ? 'active' : ''}" data-act="quick" data-place="${id}"><span>${icon}</span>${name}</button>`).join('')}
    </nav>
    ${group && group[1].length > 1 ? `<nav class="subnav" aria-label="Choose activity">${group[1].map(v => `<button class="${v === view ? 'active' : ''}" data-act="go" data-view="${v}">${VIEW_NAMES[v]}</button>`).join('')}</nav>` : ''}
    <main id="main">${content}</main>`;
  if (previousStage) document.getElementById('stage-canvas')?.replaceWith(previousStage);
  if (previousVideo && document.getElementById('video-result')?.getAttribute('src') === previousVideo.getAttribute('src'))
    document.getElementById('video-result')?.replaceWith(previousVideo);
  window.scrollTo(0, scroll);
  bindDynamic();
  updateTransportUI();
}

function townHTML(): string {
  let prompt = '';
  if (townPrompt?.type === 'door') {
    const b = BUILDINGS.find(x => x.id === townPrompt!.id)!;
    prompt = `<div class="town-prompt"><strong>${b.icon} ${esc(b.name)}</strong><button class="primary" data-act="enter" data-place="${b.id}">Go inside →</button></div>`;
  } else if (townPrompt?.type === 'npc') {
    const c = CHARACTERS[townPrompt.id as CharacterId];
    prompt = `<div class="town-prompt"><div><strong>${esc(c.name)}</strong><p>“${esc(c.quote)}” Want to play together?</p></div><div class="row wrap">
      <button class="primary small" data-act="go" data-view="story">Story Mode</button>
      <button class="small" data-act="battle">Beat Battle</button>
      <button class="small" data-act="go" data-view="rhythm">Rhythm Drop</button>
      <button class="small" data-act="go" data-view="friends">Friend Jam</button></div></div>`;
  }
  return `<section class="hero-line"><div><span class="eyebrow">WELCOME TO</span><h1>Beat Town 🎶</h1><p>Walk around, meet your Jester friends, and find hidden sound crates!</p></div><span class="pill">🎁 ${townStore.collected.length}/${CRATES.length} crates</span></section>
  <div class="card town-card">
    <canvas id="town-canvas" width="1000" height="720" aria-label="Beat Town map. Tap to walk or use arrow keys."></canvas>
    ${prompt}
    <div class="town-controls">
      <div id="joystick" class="joystick" aria-label="Virtual thumbstick"><div class="knob"></div></div>
      <div class="town-help"><strong>${esc(ch().name)}</strong><p>${esc(ch().quote)}</p><p class="muted">Tap the map, use the thumbstick, or walk with arrow keys / WASD.</p>
      <button class="small" data-act="skate">${skate ? '🛹 Skating' : '👟 Walking'}</button></div>
    </div>
  </div>
  <div class="building-list">${BUILDINGS.map(b => `<button class="building-chip" style="--track:${b.color}" data-act="enter" data-place="${b.id}"><span>${b.icon}</span><strong>${esc(b.short)}</strong><small>Enter →</small></button>`).join('')}</div>
  <div class="card row between"><div><strong>🤝 Make music with friends</strong><p class="muted">Private jams and friendly rhythm duels at the Plaza.</p></div><button data-act="go" data-view="friends">Friend Jam</button></div>`;
}

function transportHTML(scope: 'studio' | 'lesson' = 'studio'): string {
  return `<div class="transport"><button class="primary play" data-act="play" data-scope="${scope}">▶ Play</button>
  <div class="beat-lights">${[1, 2, 3, 4].map(n => `<span data-light="${n}">${n}</span>`).join('')}</div>
  <span class="now-playing" id="now-playing">Ready to make music</span></div>`;
}

function notePicker(p: Project, scope: 'studio' | 'lesson'): string {
  const t = selectedTrack;
  if (!isMelodic(t)) return '';
  const step = 0;
  const notes = p.harmony === 'major'
    ? [...new Set(availableNotes(t, 0, 'major'))]
    : availableNotes(t, step, p.harmony);
  return `<div class="note-picker"><span class="label">${TRACK_INFO[t].name} note</span>
    <button class="chip ${brush === null ? 'active' : ''}" data-act="brush" data-note="default">Default</button>
    ${t === 'piano' ? `<button class="chip ${brush === 'chord' ? 'active' : ''}" data-act="brush" data-note="chord">Chords</button>` : ''}
    ${notes.map((n, i) => `<button class="chip" data-act="brush" data-note="${i}" aria-pressed="${brush === i}">${p.harmony === 'major' ? ['Root', '3rd', '5th', 'Octave'][i] : noteName(n)}</button>`).join('')}
    <span class="muted small-text">${scope === 'lesson' ? 'Every note stays in key.' : 'Scale lock keeps every note musical.'}</span></div>`;
}

function chosenNotes(p: Project, t: Track, step: number): number[] {
  if (!isMelodic(t) || brush === null) return defaultNotes(t, step, p.harmony);
  if (brush === 'chord') return defaultNotes('piano', step, p.harmony);
  const notes = availableNotes(t, step, p.harmony);
  return [notes[Math.min(brush, notes.length - 1)]];
}

function studioHTML(): string {
  const c = ch();
  const samples = townStore.samples();
  return `<section class="hero-line"><div><span class="eyebrow">CREATE SOMETHING AMAZING</span><h1>Beat Studio</h1></div>
    <button class="ghost" data-act="save-open">💾 My Beats</button></section>
  ${guide(c.quote)}
  <div class="card">
    <div class="row between wrap"><div><h2>Step Sequencer</h2><p class="muted">Tap the boxes to turn sounds on or off.</p></div>${sectionTabs(section)}</div>
    ${transportHTML()}
    <div class="row wrap controls-inline">
      <button class="chip ${songMode ? 'active' : ''}" data-act="song-mode" aria-pressed="${songMode}">${songMode ? '✓ ' : ''}Song Mode</button>
      <button class="chip" data-act="harmony">🎼 ${project.harmony === 'minor' ? 'C-minor pentatonic' : 'C-major chords'}</button>
      <button class="chip" data-act="clear-section">Clear section</button>
    </div>
    ${notePicker(project, 'studio')}
    ${gridHTML(project, section, TRACKS, 'studio')}
    <div class="tempo-grid">
      ${rangeHTML('Tempo', 'tempo', project.bpm, 65, 160, 1, project.bpm + ' BPM', 'data-scope="studio"')}
      ${rangeHTML('Swing', 'swing', Math.round(project.swing * 100), 0, 60, 1, Math.round(project.swing * 100) + '%')}
      <button class="tap-small" data-act="studio-tap">Tap Tempo</button>
    </div>
  </div>
  <div class="card">
    <div class="row between wrap"><h2>Sound Packs</h2><span class="muted">${esc(c.name)} loves ${esc(PACKS[c.genre].name)}</span></div>
    <div class="packs">${GENRES.map(g => {
      const p = PACKS[g], owned = progress.ownsGenre(g);
      return `<button class="pack ${project.genre === g ? 'active' : ''}" style="--track:${p.color}" data-act="genre" data-genre="${g}"><strong>${owned ? '' : '🔒 '}${p.name}${g === c.genre ? ' ★' : ''}</strong><small>${p.description}</small></button>`;
    }).join('')}</div>
  </div>
  <div class="card"><div class="row between"><h2>Live Pads</h2><span class="muted">Play along! Keys A–K</span></div>
    <div class="pads">${TRACKS.map(t => `<button class="pad" style="--track:${TRACK_INFO[t].color}" data-act="pad" data-track="${t}" data-scope="studio"><span>${TRACK_INFO[t].emoji}</span><strong>${TRACK_INFO[t].name}</strong><small>${TRACK_INFO[t].key.toUpperCase()}</small></button>`).join('')}</div>
    <h3>Bonus sounds from Beat Town</h3>
    ${samples.length ? `<p class="muted">Choose a bonus sound, then tap a bonus step to add it.</p>
      <div class="row wrap">${CRATES.filter(cr => samples.includes(cr.sample)).map(cr => `<button class="chip ${bonusBrush === cr.sample ? 'active' : ''}" data-act="bonus-select" data-sample="${cr.sample}">${cr.sampleName}</button>`).join('')}</div>
      <div class="bonus-grid">${project.bonus[section].map((b, i) => `<button class="bonus-step ${b ? 'on' : ''}" data-act="bonus-step" data-step="${i}" aria-label="Bonus sound step ${i + 1}">${b ? '★' : i + 1}</button>`).join('')}</div>`
      : '<p class="muted">Explore Beat Town to find hidden sound crates and unlock extra sounds. <button class="linkish" data-act="go" data-view="town">Explore →</button></p>'}
  </div>
  <div class="two-col">
    <div class="card"><h2>Song Arrangement</h2><p class="muted">Put your sections in order to make a song.</p>
      ${arrangementHTML(project, 'studio')}
      <label class="control"><span>Length of each section</span><select data-input="bars" aria-label="Length of each section">${[1, 2, 4].map(n => `<option value="${n}" ${project.bars === n ? 'selected' : ''}>${n} bar${n > 1 ? 's' : ''}</option>`).join('')}</select></label>
    </div>
    <div class="card"><h2>Track Mixer</h2><p class="muted">M = Mute · S = Solo</p>${mixerHTML(project, 'studio')}</div>
  </div>
  <div class="card" id="save-card"><h2>Save Your Beats</h2><p class="muted">Keep up to 6 beats on this device.</p>
    <label class="control"><span>Beat name (stays on this device)</span><input id="project-name" maxlength="40" value="${esc(project.name)}" autocomplete="off"></label>
    <div class="slots">${projects.list().map((s, i) => `<div class="slot"><div><strong>Slot ${i + 1}</strong><small>${s ? esc(s.project.name) + ' · ' + s.project.bpm + ' BPM' : 'Empty'}</small></div><div class="row wrap">
      <button class="small" data-act="save" data-slot="${i}">${s ? 'Overwrite' : 'Save'}</button>
      ${s ? `<button class="small" data-act="load" data-slot="${i}">Load</button><button class="small danger" data-act="delete" data-slot="${i}">Delete</button>` : ''}</div></div>`).join('')}</div>
    <button class="ghost" data-act="new-project">＋ Start a new beat</button>
  </div>
  <div class="card"><h2>Save Audio to Device</h2><p class="muted">Export ${songMode ? 'your full song arrangement' : 'the ' + SECTION_NAMES[section] + ' loop'} as a WAV audio file.</p>${exportHTML()}</div>`;
}

function arrangementHTML(p: Project, scope: 'studio' | 'lesson'): string {
  return `<div class="arrangement">${p.arrangement.length ? p.arrangement.map((s, i) => `<div class="arr-item arr-${s}" data-arr="${i}"><span>${SECTION_NAMES[s]}</span><div class="row">
    <button data-act="arr-left" data-index="${i}" data-scope="${scope}" aria-label="Move ${SECTION_NAMES[s]} earlier" ${i === 0 ? 'disabled' : ''}>←</button>
    <button data-act="arr-remove" data-index="${i}" data-scope="${scope}" aria-label="Remove ${SECTION_NAMES[s]}">×</button></div></div>`).join('') : '<p class="muted">Your arrangement is empty.</p>'}</div>
    <div class="row wrap">${SECTIONS.map(s => `<button class="small" data-act="arr-add" data-section="${s}" data-scope="${scope}">＋ ${SECTION_NAMES[s]}</button>`).join('')}</div>`;
}
function exportHTML(): string {
  return `<div class="row wrap export-buttons"><button class="primary" data-act="export-beat" ${exporting ? 'disabled' : ''}>⬇ Export Beat Only (.wav)</button>
  <button class="secondary" data-act="export-full" ${exporting || !vocal ? 'disabled' : ''}>⬇ Export Full Track — Beat + Vocals (.wav)</button></div>
  ${!vocal ? '<p class="muted small-text">Record a vocal take to export a full track.</p>' : '<p class="muted small-text">Full-track export uses the beat and section that were playing when you recorded your vocal.</p>'}`;
}

function schoolHTML(): string {
  const l = LESSONS.find(x => x.id === lessonId)!;
  const p = lesson.project;
  const complete = isLessonComplete(lessonId, lesson);
  const stage = Math.min(lesson.stage, l.stages.length - 1);
  let extra = '';
  if (lessonId === 'tempo') {
    extra = `<div class="tempo-presets">${TEMPO_PRESETS.map(t => `<button class="chip ${lesson.heardTempos.includes(t.bpm) ? 'active' : ''}" data-act="lesson-tempo" data-bpm="${t.bpm}">▶ ${t.name}<strong>${t.bpm} BPM</strong></button>`).join('')}</div>
    ${rangeHTML('Lesson tempo', 'tempo', p.bpm, 65, 160, 1, p.bpm + ' BPM', 'data-scope="lesson"')}
    <button class="big-tap" data-act="lesson-tap">👆 Tap Tempo</button>`;
  }
  if (lessonId === 'bass' || lessonId === 'melody') {
    const t: Track = lessonId === 'bass' ? 'bass' : 'synth';
    if (lessonId === 'melody' && lesson.stage === 2) {
      extra = `<div class="row wrap">${[0, 4, 8, 12].map(i => `<button class="chord-key" data-act="lesson-chord" data-step="${i}"><strong>${chordAt(i).name}</strong><small>Beat ${i / 4 + 1}</small></button>`).join('')}</div>`;
    } else {
      extra = `<div class="keyboard">${availableNotes(t, 0, p.harmony).map((n, i) => `<button class="key" style="--track:${TRACK_INFO[t].color}" data-act="lesson-note" data-note="${i}" aria-pressed="${brush === i}">${noteName(n)}</button>`).join('')}</div>`;
    }
  }
  if (lessonId === 'song') extra = arrangementHTML(p, 'lesson') + `<button class="primary" data-act="lesson-song">▶ Play Full Song</button>`;
  if (lessonId === 'mixing') extra = mixerHTML(p, 'lesson');
  const canHelp = ['counting', 'drums', 'bass', 'melody'].includes(lessonId) || (lessonId === 'song' && lesson.stage === 0);
  return `<section class="hero-line"><div><span class="eyebrow">LEARN BY MAKING MUSIC</span><h1>Beat School</h1></div><span class="pill">🏅 ${progress.data.lessons.length}/7 badges</span></section>
  ${guide(complete ? ch().cheer : ch().quote)}
  <div class="lesson-list">${LESSONS.map((x, i) => `<button class="lesson-chip ${x.id === lessonId ? 'active' : ''}" style="--track:${x.color}" data-act="lesson" data-lesson="${x.id}"><span>${x.icon}</span><span>${i + 1}. ${x.title}</span>${progress.data.lessons.includes(x.id) ? '<b>✓</b>' : ''}</button>`).join('')}</div>
  <div class="card lesson-card" style="--track:${l.color}">
    <div class="row between"><span class="eyebrow">LESSON ${LESSONS.indexOf(l) + 1} OF 7</span><span>${complete ? '⭐ ⭐ ⭐' : `Step ${stage + 1} of ${l.stages.length}`}</span></div>
    <h2>${l.icon} ${l.title}</h2><p>${l.intro}</p>
    <div class="progress-track"><div style="width:${lesson.stage / l.stages.length * 100}%"></div></div>
    ${complete ? `<div class="celebration"><div>🏅</div><h2>${l.badge}!</h2><p>You earned a Producer Badge. Amazing work!</p><div class="row wrap center">
      ${LESSONS.indexOf(l) < 6 ? `<button class="primary" data-act="lesson" data-lesson="${LESSONS[LESSONS.indexOf(l) + 1].id}">Next Lesson →</button>` : ''}
      <button data-act="lesson-use">Use this beat in Studio</button><button data-act="lesson" data-lesson="${l.id}">Practice again</button></div></div>`
      : `<div class="instruction">${l.stages[stage]}</div>${checksHTML(lessonChecks(lessonId, lesson))}`}
    ${transportHTML('lesson')}
    ${extra}
    ${gridHTML(p, lessonId === 'song' ? lessonSection : 'verse', lessonTracks(lessonId), 'lesson', complete ? [] : lessonTargets(lessonId, lesson))}
    ${lessonId === 'song' ? sectionTabs(lessonSection, 'lesson') : ''}
    <div class="row wrap">${canHelp && !complete ? '<button class="ghost small" data-act="lesson-help">Show me this step</button>' : ''}<button class="ghost small" data-act="lesson" data-lesson="${l.id}">Restart lesson</button></div>
  </div>
  <div class="card"><h2>My Producer Badges</h2><div class="badges">${LESSONS.map(x => `<div class="badge ${progress.data.lessons.includes(x.id) ? 'earned' : ''}"><span>${progress.data.lessons.includes(x.id) ? x.icon : '🔒'}</span><small>${x.badge}</small></div>`).join('')}</div></div>`;
}

function vocalHTML(): string {
  const busy = vocalStatus !== 'idle';
  return `<section class="hero-line"><div><span class="eyebrow">SING IT OR RAP IT</span><h1>Vocal Booth</h1></div><span class="pill">🔒 100% on device</span></section>
  ${guide('Use headphones so your recording captures just your voice!')}
  <div class="card vocal-card">
    <div class="row between wrap"><h2>Record your voice</h2>${sectionTabs(section)}</div>
    <div class="row wrap"><button class="chip ${songMode ? 'active' : ''}" data-act="song-mode" ${busy ? 'disabled' : ''}>${songMode ? '✓ ' : ''}Record over full song</button>
    <label class="inline-label">Loop length <select data-input="vocal-bars" ${busy || songMode ? 'disabled' : ''}>${[1, 2, 4, 8].map(n => `<option value="${n}" ${vocalBars === n ? 'selected' : ''}>${n} bar${n > 1 ? 's' : ''}</option>`).join('')}</select></label></div>
    <div class="count-display" id="vocal-count">${vocalStatus === 'recording' ? '● REC' : vocal ? '✓' : '🎤'}</div>
    <canvas id="vocal-wave" class="wave" width="800" height="160" aria-label="Vocal waveform"></canvas>
    <div class="level"><div id="vocal-level"></div></div>
    <p id="vocal-message" class="center-text" role="status">${esc(vocalMessage)}</p>
    <div class="row wrap center">
      ${busy ? '<button class="danger big" data-act="vocal-stop">■ Stop Recording</button>' : `<button class="record big" data-act="vocal-record">● ${vocal ? 'Re-record' : 'Record'}</button>`}
      <button data-act="vocal-play" ${!vocal || busy ? 'disabled' : ''}>▶ Playback Review</button>
      <button data-act="stop" ${busy ? 'disabled' : ''}>■ Stop Playback</button>
      <button class="ghost" data-act="vocal-clear" ${!vocal || busy ? 'disabled' : ''}>Clear Take</button>
    </div>
    <button class="ghost small" data-act="vocal-practice" ${busy ? 'disabled' : ''}>🎵 Use a practice vocal (no microphone)</button>
    ${vocal ? `<p class="muted center-text">${vocal.synthetic ? 'Practice vocal' : 'Your vocal take'} · ${vocal.duration.toFixed(1)} seconds · ${vocal.mode === 'song' ? 'Full song' : SECTION_NAMES[vocal.section]}</p>` : ''}
  </div>
  <div class="card"><h2>Fun Voice Modes</h2><div class="three-col">${VOICE_MODES.map(v => `<button class="choice ${voiceMode === v.id ? 'active' : ''}" data-act="voice" data-voice="${v.id}"><strong>${v.name}</strong><small>${v.description}</small></button>`).join('')}</div>
    ${rangeHTML('Beat volume', 'beat-balance', Math.round(balance.beat * 100), 0, 100, 1, Math.round(balance.beat * 100) + '%')}
    ${rangeHTML('Vocal volume', 'vocal-balance', Math.round(balance.vocal * 100), 0, 100, 1, Math.round(balance.vocal * 100) + '%')}
  </div>
  <div class="card"><h2>Save Audio to Device</h2>${exportHTML()}</div>`;
}

function videoHTML(): string {
  const busy = videoStatus !== 'idle';
  return `<section class="hero-line"><div><span class="eyebrow">LIGHTS, CAMERA, MUSIC!</span><h1>Music Video Studio</h1></div><span class="pill">🔒 100% on device</span></section>
  <div class="card">
    <div class="stage-wrap"><canvas id="stage-canvas" width="960" height="540" aria-label="Music video stage"></canvas>
      <div id="video-indicator" class="video-indicator" hidden>● REC <span>0:00</span></div></div>
    <p class="muted" role="status">${esc(videoMessage)}</p>
    <div class="row wrap">
      <button data-act="camera" ${busy ? 'disabled' : ''}>${camera.stream ? '📷 Turn Camera Off' : '📷 Turn On Camera'}</button>
      <button data-act="video-preview" ${busy ? 'disabled' : ''}>${transport.owner === 'video' ? '■ Stop Preview' : '▶ Preview Stage'}</button>
      ${videoStatus === 'recording' || videoStatus === 'count' ? '<button class="danger" data-act="video-stop">■ Stop Video</button>' : `<button class="record" data-act="video-record" ${busy ? 'disabled' : ''}>● Record Music Video</button>`}
    </div>
  </div>
  <div class="two-col">
    <div class="card"><h2>Stage Theme</h2><div class="three-col">${THEMES.map(t => `<button class="choice theme theme-${t.id} ${theme === t.id ? 'active' : ''}" data-act="theme" data-theme="${t.id}">${t.name}</button>`).join('')}</div></div>
    <div class="card"><h2>Audio Source</h2><div class="row wrap">
      <button class="chip ${videoAudio === 'beat' ? 'active' : ''}" data-act="video-audio" data-audio="beat" ${busy ? 'disabled' : ''}>Beat Only</button>
      <button class="chip ${videoAudio === 'vocal' ? 'active' : ''}" data-act="video-audio" data-audio="vocal" ${busy || !vocal ? 'disabled' : ''}>Beat + Recorded Vocals</button>
      </div><p class="muted">${vocal ? 'Vocals use your selected voice mode: ' + VOICE_MODES.find(v => v.id === voiceMode)!.name : 'Record a vocal or make a practice vocal in the Vocal Booth to add singing.'}</p>
      ${videoAudio === 'beat' ? `<div class="row wrap">${sectionTabs(section)}<button class="chip ${songMode ? 'active' : ''}" data-act="song-mode" ${busy ? 'disabled' : ''}>${songMode ? '✓ ' : ''}Song Mode</button></div>` : ''}
    </div>
  </div>
  <div class="card"><h2>Dancing Crew</h2>${companionsHTML()}</div>
  ${videoBlob ? `<div class="card"><h2>Your Music Video</h2><video id="video-result" src="${videoURL}" controls playsinline></video><button class="primary" data-act="video-save">⬇ Save Video to Device</button></div>` : ''}`;
}

function companionsHTML(): string {
  return `<div class="companions">${CHARACTER_IDS.filter(id => id !== progress.data.selectedCharacter).map(id => `<button class="companion ${progress.data.equippedCharacters.includes(id) ? 'active' : ''}" data-act="companion" data-character="${id}">${avatarImage(crewLook(progress, id))}<span>${esc(CHARACTERS[id].name)}</span><small>${progress.data.equippedCharacters.includes(id) ? '✓ Dancing' : '＋ Add dancer'}</small></button>`).join('')}</div>`;
}

function lockerHTML(): string {
  const selected = progress.data.selectedCharacter;
  const av = progress.avatarFor();
  const c = ch();
  return `<section class="hero-line"><div><span class="eyebrow">MEET THE LITTLE JESTER CREW</span><h1>Jester Locker</h1></div><span class="pill">All 5 Jesters free!</span></section>
  <div class="card"><h2>Choose Your Jester</h2><div class="characters">${CHARACTER_IDS.map((id, i) => {
    const x = CHARACTERS[id];
    return `<button class="character ${id === selected ? 'active' : ''}" style="--track:${x.color}" data-act="character" data-character="${id}">
      ${i === 0 ? '<span class="flagship">#1 LEAD</span>' : ''}${avatarImage(id === selected ? playerLook(progress) : crewLook(progress, id))}
      <strong>${esc(x.name)}</strong><small>${esc(x.vibe)}</small><span class="character-select">${id === selected ? '✓ Selected' : 'Choose'}</span></button>`;
  }).join('')}</div></div>
  <div class="card customize"><div class="custom-preview">${avatarImage(playerLook(progress), 'large')}<h2>${esc(c.name)}</h2><p>${esc(c.bio)}</p><p class="quote">“${esc(c.quote)}”</p>
    <p class="muted">Dance: ${esc(c.danceName)}</p><button class="primary" data-act="signature">▶ Try signature vibe</button></div>
    <div class="custom-options"><h2>Make It Yours</h2><p class="muted">Every skin tone and hairstyle is free.</p>
      <h3>Skin Tone</h3><div class="swatches">${SKIN_TONES.map(s => `<button class="swatch ${av.skin === s.id ? 'active' : ''}" style="background:${s.color}" data-act="skin-tone" data-skin="${s.id}" aria-label="${s.name}" aria-pressed="${av.skin === s.id}"></button>`).join('')}</div>
      <h3>Hairstyle</h3><div class="row wrap">${HAIRSTYLES.map(h => `<button class="chip ${av.hair === h.id ? 'active' : ''}" data-act="hair" data-hair="${h.id}">${h.name}</button>`).join('')}</div>
      <button class="ghost small" data-act="avatar-reset">Reset original look</button>
    </div></div>
  <div class="card"><h2>Dress Up</h2><p class="muted">Earn Stars and Studio Coins by playing lessons, Story Mode, and Rhythm Drop.</p>
    ${WEAR_SLOTS.map(slot => `<h3>${slot.name}</h3><div class="shop-grid">${SHOP.filter(i => i.slot === slot.id).map(shopItemHTML).join('')}</div>`).join('')}
  </div>`;
}

function shopItemHTML(i: typeof SHOP[number]): string {
  const owned = i.free || progress.data.owned.includes(i.id);
  const equipped = progress.isEquipped(i.id);
  let preview = `<span class="shop-icon">${i.icon}</span>`;
  if (i.slot) {
    const look = playerLook(progress);
    look.loadout = { ...look.loadout, [i.slot]: i.id };
    preview = avatarImage(look, 'shop-avatar');
  }
  const cost = [i.stars ? `⭐ ${i.stars}` : '', i.coins ? `🪙 ${i.coins}` : ''].filter(Boolean).join(' · ');
  return `<div class="shop-item ${equipped ? 'equipped' : ''}">${preview}<strong>${esc(i.name)}</strong><small>${esc(i.description)}</small>
    ${owned ? (i.kind === 'sound' ? `<button class="small" data-act="use-pack" data-genre="${i.genre}">Use sound pack</button>` :
      `<button class="small ${equipped ? 'active' : ''}" data-act="equip" data-item="${i.id}">${equipped ? '✓ Equipped' : 'Equip'}</button>`)
      : `<button class="small primary" data-act="buy" data-item="${i.id}" ${progress.canAfford(i.id) ? '' : 'disabled'}>Unlock ${cost}</button>`}</div>`;
}

function roomHTML(): string {
  return `<section class="hero-line"><div><span class="eyebrow">YOUR CREATIVE HOME</span><h1>My Studio</h1></div><button data-act="go" data-view="locker">Jester Locker</button></section>
  <div class="card studio-room"><div class="wall"><h2>Wall of Fame</h2><div class="plaques">
    ${CHAPTERS.map(c => {
      const earned = progress.data.completedChapters.includes(c.id);
      return `<div class="plaque ${earned ? 'earned' : ''} ${c.id === 4 ? 'gold' : c.id === 5 ? 'platinum' : ''}"><span>${earned ? (c.id >= 4 ? '🏆' : c.icon) : '☆'}</span><small>${c.reward}</small></div>`;
    }).join('')}</div></div>
    <div class="room-floor">${[playerLook(progress), ...progress.data.equippedCharacters.map(id => crewLook(progress, id))].map(l => avatarImage(l, 'dancing')).join('')}</div>
  </div>
  <div class="card"><h2>Dancing Crew</h2>${companionsHTML()}</div>
  <div class="card"><h2>Bonus Sound Packs</h2><div class="shop-grid">${SHOP.filter(i => i.kind === 'sound').map(shopItemHTML).join('')}</div></div>
  <div class="card"><h2>Pad Skins</h2><div class="shop-grid">${SHOP.filter(i => i.kind === 'skin').map(shopItemHTML).join('')}</div><button class="ghost small" data-act="equip" data-item="classic">Use classic pads</button></div>
  <div class="card"><h2>Stage Effects</h2><div class="shop-grid">${SHOP.filter(i => i.kind === 'effect').map(shopItemHTML).join('')}</div></div>
  <div class="card"><h2>Beat Town Treasures</h2><div class="row wrap">${CRATES.map(c => `<span class="chip">${townStore.collected.includes(c.id) ? '✓ ' + c.sampleName : '❔ ' + c.location}</span>`).join('')}</div></div>`;
}

function storyHTML(): string {
  const e = evidence();
  const c = CHAPTERS[chapter - 1];
  const done = progress.data.completedChapters.includes(chapter);
  const rival = CHARACTERS[rivalFor(progress.data.selectedCharacter)];
  const hype = battleHype(e);
  return `<section class="hero-line"><div><span class="eyebrow">YOUR MUSIC ADVENTURE</span><h1>Rise to Platinum</h1></div><span class="pill">${progress.data.completedChapters.length}/5 chapters</span></section>
  ${guide(done ? ch().cheer : ch().quote)}
  <div class="chapters">${CHAPTERS.map(x => {
    const unlocked = isChapterUnlocked(progress, x.id), completed = progress.data.completedChapters.includes(x.id);
    return `<button class="chapter ${chapter === x.id ? 'active' : ''} ${completed ? 'completed' : ''}" data-act="chapter" data-chapter="${x.id}" ${unlocked ? '' : 'disabled'}><span>${unlocked ? x.icon : '🔒'}</span><small>Chapter ${x.id}</small><strong>${x.title}</strong>${completed ? '<b>✓ Complete</b>' : ''}</button>`;
  }).join('')}</div>
  <div class="card story-card"><span class="eyebrow">CHAPTER ${c.id}</span><h2>${c.icon} ${c.title}</h2>
    <p>${esc(c.id === 3 ? c.story.replace('DJ Jingles', rival.name) : c.id === 1 ? c.story.replace("Lil' Jester", ch().name) : c.story)}</p>
    ${chapter === 3 ? `<div class="battle"><div>${avatarImage(playerLook(progress))}<strong>${esc(ch().name)}</strong><div class="meter"><div style="width:${hype.player}%"></div></div><small>Crowd hype: ${hype.player}</small></div><b>VS</b><div>${avatarImage(crewLook(progress, rival.id))}<strong>${esc(rival.name)}</strong><div class="meter"><div style="width:${hype.rival}%"></div></div><small>Crowd hype: ${hype.rival}</small></div></div>` : ''}
    <p class="muted">Mission beat: <strong>${SECTION_NAMES[section]}</strong> · ${project.bpm} BPM</p>
    ${checksHTML(chapterChecks(chapter, e))}
    <div class="row wrap">
      <button data-act="go" data-view="studio">🎹 Edit Beat</button>
      ${chapter === 1 ? '<button class="primary" data-act="story-listen">▶ Play 4-Bar Groove</button>' : ''}
      ${chapter === 2 ? '<button class="primary" data-act="rhythm-start" data-kind="talent">▶ Start Talent Show</button>' : ''}
      ${chapter === 3 ? '<button class="primary" data-act="battle">▶ Start Beat Battle</button>' : ''}
      ${chapter === 4 ? '<button class="primary" data-act="go" data-view="vocal">🎤 Vocal Booth</button>' : ''}
      ${chapter === 5 ? '<button data-act="story-song">▶ Play Full Song</button><button class="primary" data-act="go" data-view="video">🎬 Film Music Video</button>' : ''}
    </div>
    <div class="reward"><span>Reward: <strong>${c.reward}</strong> · ⭐ ${c.stars} · 🪙 ${c.coins}</span>
      ${done ? (chapter < 5 ? `<button class="primary" data-act="chapter" data-chapter="${chapter + 1}">Next Chapter →</button>` : '<strong>🏆 Platinum Producer!</strong>') :
      `<button class="primary" data-act="chapter-complete" ${canComplete(chapter, e) ? '' : 'disabled'}>Claim Reward</button>`}</div>
  </div>
  <div class="card"><h2>Your Crew Is Cheering!</h2><div class="cheer-crew">${CHARACTER_IDS.map(id => `<div>${avatarImage(crewLook(progress, id), 'dancing')}<small>${esc(CHARACTERS[id].cheer)}</small></div>`).join('')}</div></div>`;
}

function rhythmHTML(): string {
  const rival = CHARACTERS[rivalFor(progress.data.selectedCharacter)];
  const title = rhythmKind === 'battle' ? 'Beat Battle vs. ' + rival.name : rhythmKind === 'duel' ? 'Friendly Rhythm Duel' : rhythmKind === 'talent' ? 'Talent Show Performance' : 'Rhythm Drop';
  const chart = generateChart(project, section, 4);
  return `<section class="hero-line"><div><span class="eyebrow">PLAY YOUR OWN BEAT</span><h1>${esc(title)}</h1></div><span class="pill">🏆 Best: ${progress.data.highScore}</span></section>
  <div class="card">
    <div class="row between wrap"><div class="rhythm-player">${avatarImage(playerLook(progress))}<div><strong id="rhythm-score">${rhythm?.score ?? 0}</strong><small>Score</small></div></div>
      <div><strong id="rhythm-streak">0</strong><small>Streak</small></div>
      <div class="rhythm-hype"><small>Crowd hype</small><div class="meter"><div id="rhythm-hype"></div></div></div></div>
    <div class="rhythm-wrap"><canvas id="rhythm-canvas" width="600" height="600" aria-label="Four-lane falling note game"></canvas></div>
    <div class="rhythm-lanes">${LANES.map((l, i) => `<button class="lane-button" style="--track:${l.color}" data-lane="${i}" aria-label="Hit ${l.name}">${l.name}<small>${l.key.toUpperCase()}</small></button>`).join('')}</div>
    <p id="rhythm-message" class="center-text" role="status">${esc(rhythmResult || 'Tap each lane when its note reaches the glowing line.')}</p>
    <div class="row between wrap">${rhythmRunning ? '<button class="danger" data-act="rhythm-stop">■ Stop Game</button>' : `<div class="row wrap">${rhythmKind === 'free' ? sectionTabs(section) : ''}<button class="primary" data-act="rhythm-start" data-kind="${rhythmKind}">▶ ${rhythm ? 'Play Again' : 'Start Rhythm Drop'}</button>
      ${rhythmKind !== 'free' ? `<button data-act="go" data-view="${rhythmKind === 'duel' ? 'friends' : 'story'}">Back</button>` : ''}</div>`}
      <span class="muted">${project.bpm} BPM · ${chart.length} notes</span></div>
    ${rhythmKind === 'talent' ? `<p class="muted">Reach ${TALENT_TARGET} points to finish the Talent Show.</p>` : ''}
    ${rhythmKind === 'duel' && jam.active ? `<div class="duel-scores">${jam.players.map(p => `<div>${avatarImage(p.look)}<strong>${esc(p.name)}</strong><span>${p.score}${p.finished ? ' ✓' : ''}</span></div>`).join('')}</div>` : ''}
  </div>`;
}

function friendsHTML(): string {
  if (!jam.active) return `<section class="hero-line"><div><span class="eyebrow">PRIVATE & SAFE</span><h1>Friend Jam</h1></div></section>
  ${guide('Invite friends to make music together!')}
  <div class="card"><h2>Choose a Game</h2><div class="two-col">
    <button class="choice ${jamMode === 'coop' ? 'active' : ''}" data-act="jam-mode" data-mode="coop"><strong>🤝 Co-Op Jam Session</strong><small>2–4 friends build one beat together</small></button>
    <button class="choice ${jamMode === 'duel' ? 'active' : ''}" data-act="jam-mode" data-mode="duel"><strong>🎮 Friendly Rhythm Drop Duel</strong><small>1v1 rhythm game, or play a friendly Jester bot</small></button>
  </div></div>
  <div class="two-col">
    <div class="card"><h2>Start a Private Room</h2><p class="muted">Connect separate tabs or windows on this device using a private 4-letter code.</p><button class="primary" data-act="jam-create">Create Room</button>
      <h3>Pass & Jam</h3><p class="muted">Take turns together on the same phone or tablet.</p><button class="secondary" data-act="jam-local">Start Pass & Jam</button></div>
    <div class="card"><h2>Join a Friend</h2><p class="muted">Enter your friend's 4-letter room code.</p>
      <div class="code-display" aria-label="Room code">${esc(joinCode.padEnd(4, '·').split('').join(' '))}</div>
      <div class="letter-pad">${'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('').map(l => `<button data-act="code-letter" data-letter="${l}">${l}</button>`).join('')}</div>
      <div class="row"><button data-act="code-clear">Clear</button><button class="primary" data-act="jam-join" ${joinCode.length === 4 ? '' : 'disabled'}>Join Room</button></div>
    </div>
  </div>
  <p class="muted center-text">No chat, no custom names, and no stranger matchmaking. Your voice and camera are never shared.</p>
  ${friendMessage ? `<p class="center-text">${esc(friendMessage)}</p>` : ''}`;

  const me = jam.players.find(p => p.id === jam.me);
  return `<section class="hero-line"><div><span class="eyebrow">${jam.local ? 'PASS & JAM' : 'PRIVATE FRIEND ROOM'}</span><h1>${jam.mode === 'coop' ? 'Co-Op Jam Session' : 'Friendly Rhythm Duel'}</h1></div><button data-act="jam-leave">Leave Room</button></section>
  <div class="card"><div class="row between wrap"><div><span class="label">ROOM CODE</span><div class="code-display">${esc(jam.code)}</div></div><span class="pill">${jam.players.length}/${jam.capacity} players</span></div>
    ${!jam.local && !jam.host ? '<p class="muted">Waiting for the host… Make sure the room is open in another tab of this app.</p>' : ''}
    <div class="jam-players">${jam.players.map(p => `<div class="jam-player ${p.id === jam.me ? 'active' : ''}" data-player="${p.id}">
      <div class="jam-avatar">${avatarImage(p.look, 'dancing')}<span class="emote-bubble"></span></div><strong>${esc(p.name)}</strong><small>${p.bot ? 'Friendly Jester bot' : p.id === jam.me ? 'You' : 'Friend'}</small>
      ${jam.mode === 'duel' ? `<b>${p.score} points${p.finished ? ' ✓' : ''}</b>` : ''}
      ${jam.local && p.id !== jam.me ? `<button class="small" data-act="jam-select" data-player="${p.id}">Pass turn</button>` : ''}</div>`).join('')}</div>
    <div class="row wrap">
      ${jam.local && jam.players.length < jam.capacity ? '<button data-act="jam-add">＋ Add another player</button>' : ''}
      ${jam.mode === 'duel' && jam.isHost && jam.players.length < 2 ? '<button data-act="jam-bot">＋ Add friendly Jester bot</button>' : ''}
    </div>
    <h3>Send a cheer</h3><div class="row wrap">${EMOTES.map(e => `<button class="chip" data-act="emote" data-emote="${esc(e)}">${esc(e)}</button>`).join('')}</div>
    <p class="muted small-text">${me ? 'Playing as ' + esc(me.name) : ''}</p>
  </div>
  ${jam.mode === 'coop' ? `<div class="card"><div class="row between wrap"><h2>Shared Beat Grid</h2>${sectionTabs(jamSection, 'friends')}</div>
    ${transportHTML()}
    ${gridHTML(jam.project, jamSection, TRACKS, 'studio').replaceAll('data-scope="studio"', 'data-scope="friends"')}
    <div class="pads compact">${TRACKS.map(t => `<button class="pad" style="--track:${TRACK_INFO[t].color}" data-act="pad" data-track="${t}" data-scope="friends"><span>${TRACK_INFO[t].emoji}</span><strong>${TRACK_INFO[t].name}</strong></button>`).join('')}</div>
    <button data-act="jam-copy">Use shared beat in my Studio</button></div>`
    : `<div class="card"><h2>Ready, set, tap!</h2><p class="muted">Everyone plays the same beat. Have fun and cheer for each other!</p>
      <div class="row wrap"><button class="primary" data-act="duel-start" ${jam.players.length < 2 ? 'disabled' : ''}>▶ Play My Turn</button>
      ${jam.isHost ? '<button data-act="jam-round">New Round</button>' : ''}</div>
      ${jam.players.length >= 2 && jam.players.every(p => p.finished) ? `<p class="instruction">${duelResult()}</p>` : ''}</div>`}`;
}
function duelResult(): string {
  const sorted = [...jam.players].sort((a, b) => b.score - a.score);
  if (sorted[0].score === sorted[1].score) return 'It’s a friendly tie! Encore!';
  return esc(sorted[0].name) + ' wins this round! Great playing, everyone!';
}
function showEmote(id: string, text: string): void {
  document.querySelectorAll<HTMLElement>('[data-player]').forEach(el => {
    if (el.dataset.player === id) {
      const b = el.querySelector('.emote-bubble');
      if (b) {
        b.textContent = text; b.classList.add('show');
        setTimeout(() => b.classList.remove('show'), 2500);
      }
    }
  });
}


// ---------- Playback and navigation ----------
async function playProject(p: Project, owner: string, playMode: PlayMode = 'loop', sec: Section = section, onEnd?: (completed: boolean) => void): Promise<void> {
  try {
    await transport.start({ project: p, mode: playMode, section: sec, owner, loop: playMode === 'loop', onEnd });
  } catch (err) { toast((err as Error).message || 'Audio could not start.'); }
  updateTransportUI();
}

async function stopAll(): Promise<void> {
  if (vocalStatus !== 'idle') finishVocal();
  if (videoStatus === 'recording' || videoStatus === 'count') await finishVideo();
  if (rhythmRunning) {
    rhythmRunning = false;
    rhythmResult = 'Game stopped. Try again whenever you like!';
  }
  transport.stop();
  recordToken++;
  recorder.cancel();
}

async function navigate(next: View): Promise<void> {
  if (next === view) { render(); return; }
  await stopAll();
  camera.stop();
  keys.clear();
  town.input = { x: 0, y: 0 };
  town.stopWalking();
  view = next;
  if (next === 'town') town.refreshNPCs();
  if (next === 'rhythm' && rhythmKind === 'duel' && !jam.active) rhythmKind = 'free';
  render();
  window.scrollTo(0, 0);
}

function enter(place: string): void {
  const map: Record<string, View> = { town: 'town', studio: 'studio', stage: 'vocal', shop: 'locker', plaza: 'story', friends: 'friends' };
  void navigate(map[place] ?? 'town');
}

function scopedProject(scope: string | undefined): Project {
  return scope === 'lesson' ? lesson.project : scope === 'friends' ? jam.project : project;
}

function checkLesson(): void {
  const before = isLessonComplete(lessonId, lesson);
  const changedStage = advanceLesson(lessonId, lesson);
  if (changedStage && !before && isLessonComplete(lessonId, lesson)) {
    const awarded = progress.completeLesson(lessonId);
    toast(awarded ? '🏅 Producer Badge earned! +1 Star · +15 Coins' : '🏅 Lesson complete! Great practice!');
  }
  if (changedStage && lessonId === 'melody' && lesson.stage === 2) brush = null;
}

// ---------- Vocal recording ----------
async function startVocal(): Promise<void> {
  if (vocalStatus !== 'idle') return;
  transport.stop();
  const token = ++recordToken;
  vocalStatus = 'preparing';
  vocalMessage = 'Getting your microphone ready…';
  render();
  try {
    const ctx = await transport.ensure();
    const p = clone(project);
    const m = mode(), sec = section;
    await recorder.prepare(ctx, p, m, sec);
    if (token !== recordToken) { recorder.cancel(); return; }
    vocalStatus = 'count';
    vocalMessage = 'Get ready… 1 - 2 - 3 - 4';
    render();
    const loops = m === 'song' ? 1 : vocalBars;
    // Build a recording arrangement so a loop can run for a fixed number of bars.
    let playProjectData = p;
    let playModeData = m;
    if (m === 'loop') {
      playProjectData = clone(p);
      playProjectData.arrangement = Array(loops).fill(sec);
      playProjectData.bars = 1;
      playModeData = 'song';
    }
    await transport.start({
      project: playProjectData, mode: playModeData, section: sec, loop: false, countIn: true, owner: 'vocal',
      balance: { beat: balance.beat, vocal: 1 },
      onStart: () => {
        if (token !== recordToken) return;
        vocalStatus = 'recording';
        vocalMessage = 'Recording! Sing or rap along.';
        render();
      },
      onEnd: completed => {
        if (token !== recordToken) return;
        if (completed) finishVocal(transportEndTime);
        else cancelVocal();
      },
    });
    recorder.markStart(transport.startAt);
    transportEndTime = transport.startAt + arrangementDuration(playProjectData, playModeData);
  } catch (err) {
    if (token !== recordToken) return;
    recorder.cancel();
    vocalStatus = 'idle';
    vocalMessage = micErrorMessage(err);
    render();
  }
}
let transportEndTime = 0;

function finishVocal(end?: number): void {
  const wasRecording = vocalStatus === 'recording' || (vocalStatus === 'count' && !!transport.ctx && transport.ctx.currentTime >= transport.startAt);
  if (!wasRecording) { cancelVocal(); return; }
  const take = recorder.finish(end);
  vocalStatus = 'idle';
  recordToken++;
  if (transport.owner === 'vocal') transport.stop();
  if (take && take.duration > .05) {
    // Store the original project mode for review and export.
    vocal = take;
    story.vocal = true;
    persistStory();
    vocalMessage = 'Great take! Press Playback Review to hear your voice with the beat.';
  } else vocalMessage = 'The recording was too short. Try again!';
  if (view === 'vocal') render();
}
function cancelVocal(): void {
  recordToken++;
  recorder.cancel();
  vocalStatus = 'idle';
  if (transport.owner === 'vocal') transport.stop();
  vocalMessage = 'Recording cancelled. Your previous take is still here.';
  if (!vocal) vocalMessage = 'Recording cancelled. Press Record when you are ready.';
  if (view === 'vocal') render();
}

async function reviewVocal(): Promise<void> {
  if (!vocal) return;
  const take = vocal;
  let p = take.project;
  let m = take.mode;
  if (m === 'loop') {
    p = clone(p);
    p.arrangement = Array(Math.max(1, Math.ceil((take.duration - .02) / barDuration(p.bpm)))).fill(take.section);
    p.bars = 1;
    m = 'song';
  }
  await transport.start({
    project: p, mode: m, section: take.section, loop: false,
    vocal: take, voiceMode, balance, owner: 'review',
  });
}

// ---------- Video ----------
function videoSource(): { p: Project; m: PlayMode; s: Section; take: VocalTake | null } {
  if (videoAudio === 'vocal' && vocal) return { p: vocal.project, m: vocal.mode, s: vocal.section, take: vocal };
  return { p: project, m: mode(), s: section, take: null };
}
let activeVideoSource = expandedVideo(videoSource());

async function previewVideo(): Promise<void> {
  if (transport.owner === 'video') { transport.stop(); render(); return; }
  activeVideoSource = expandedVideo(videoSource());
  const v = activeVideoSource;
  await transport.start({
    project: v.p, mode: v.m, section: v.s, loop: !v.take, vocal: v.take, voiceMode,
    balance: v.take ? balance : undefined, owner: 'video',
    onEnd: () => { if (view === 'video' && videoStatus === 'idle') render(); },
  });
  render();
}

function expandedVideo(v: ReturnType<typeof videoSource>): ReturnType<typeof videoSource> {
  if (!v.take || v.m !== 'loop') return v;
  const p = clone(v.p);
  p.arrangement = Array(Math.max(1, Math.ceil((v.take.duration - .02) / barDuration(p.bpm)))).fill(v.s);
  p.bars = 1;
  return { p, m: 'song', s: v.s, take: v.take };
}

async function startVideo(): Promise<void> {
  if (videoStatus !== 'idle') return;
  transport.stop();
  const token = ++videoToken;
  try {
    await transport.ensure();
    const canvas = $<HTMLCanvasElement>('canvas#stage-canvas') as unknown as HTMLCanvasElement | null;
    if (!canvas) throw new Error('Stage is not ready.');
    if (typeof MediaRecorder === 'undefined' || !canvas.captureStream) throw new Error('Video recording is not supported on this device.');
    activeVideoSource = expandedVideo(videoSource());
    const v = activeVideoSource;
    const capture = transport.enableCapture();
    videoStatus = 'count';
    videoMessage = 'Get ready! Your music video starts after 4 beats.';
    render();
    await transport.start({
      project: v.p, mode: v.m, section: v.s, loop: !v.take, countIn: true,
      vocal: v.take, voiceMode, balance: v.take ? balance : undefined, owner: 'video',
      onStart: () => {
        if (token !== videoToken || videoStatus !== 'count') return;
        try {
          const current = document.getElementById('stage-canvas') as HTMLCanvasElement | null;
          if (!current) throw new Error('Stage is not ready.');
          stageRecorder.start(current, capture.stream);
          videoStatus = 'recording';
          videoStarted = performance.now();
          videoMessage = 'Recording your music video on this device.';
          render();
        } catch (err) {
          videoMessage = (err as Error).message;
          void finishVideo();
        }
      },
      onEnd: () => {
        if (token === videoToken && (videoStatus === 'recording' || videoStatus === 'count')) void finishVideo();
      },
    });
  } catch (err) {
    videoStatus = 'idle';
    transport.disableCapture();
    videoMessage = (err as Error).message || 'Could not record the video.';
    render();
  }
}

async function finishVideo(): Promise<void> {
  if (videoStatus !== 'recording' && videoStatus !== 'count') return;
  const wasRecording = videoStatus === 'recording';
  videoStatus = 'saving';
  videoToken++;
  const blob = wasRecording ? await stageRecorder.stop() : null;
  if (transport.owner === 'video') transport.stop();
  transport.disableCapture();
  videoStatus = 'idle';
  if (blob && blob.size) {
    if (videoURL) URL.revokeObjectURL(videoURL);
    videoBlob = blob;
    videoURL = URL.createObjectURL(blob);
    videoMessage = 'Your music video is ready! Watch it below or save it to your device.';
    story.videoRecorded = true;
    persistStory();
  } else videoMessage = 'Video recording stopped. Try recording again!';
  if (view === 'video') render();
}

// ---------- Rhythm ----------
async function startRhythm(kind: typeof rhythmKind): Promise<void> {
  await stopAll();
  let p = project, sec = section;
  if (kind === 'duel') {
    if (!jam.active) return;
    p = jam.project; sec = 'hook';
  }
  const chart = generateChart(p, sec, 4);
  if (!chart.length) {
    toast('Add some drums or melody to this section before playing Rhythm Drop.');
    return;
  }
  rhythmKind = kind;
  rhythmProject = clone(p);
  rhythmSection = sec;
  rhythm = new RhythmGame(chart, barDuration(p.bpm) * 4);
  rhythmResult = '';
  rhythmDuelPlayer = kind === 'duel' ? jam.me : '';
  if (view !== 'rhythm') {
    camera.stop();
    view = 'rhythm';
  }
  rhythmRunning = true;
  render();
  try {
    await transport.start({
      project: rhythmProject, mode: 'loop', section: sec, loop: true, countIn: true, owner: 'rhythm',
      onEnd: () => {
        if (rhythmRunning) {
          rhythmRunning = false;
          rhythmResult = 'Game stopped.';
          if (view === 'rhythm') render();
        }
      },
    });
  } catch (err) {
    rhythmRunning = false;
    toast((err as Error).message);
    render();
  }
}

function hitLane(lane: Lane): void {
  if (!rhythm || !rhythmRunning || !transport.ctx) return;
  const st = transport.state();
  const result = rhythm.hit(lane, st.elapsed);
  const l = LANES[lane];
  const note = [...rhythm.notes].reverse().find(n => n.lane === lane && n.result && n.result !== 'Miss');
  // The backing beat already plays; add a subtle live hit for feedback.
  void transport.pad(rhythmProject, note?.track ?? l.track, note?.notes ?? defaultNotes(l.track, 0, rhythmProject.harmony));
  const btn = document.querySelector<HTMLElement>(`.lane-button[data-lane="${lane}"]`);
  if (btn) {
    btn.classList.add('hit');
    setTimeout(() => btn.classList.remove('hit'), 120);
  }
  if (result) lastJudgmentTime = performance.now();
}
let lastJudgmentTime = 0;

function endRhythm(): void {
  if (!rhythm || !rhythmRunning) return;
  rhythmRunning = false;
  transport.stop();
  const r = rhythm;
  const reward = progress.recordRhythm(r.score, r.hits);
  if (rhythmKind === 'talent' || rhythmKind === 'battle' || rhythmKind === 'free') {
    if (rhythmKind === 'battle') {
      story.battleFinished = true;
      story.rhythmScore = r.score;
    } else if (rhythmKind === 'talent') {
      story.rhythmFinished = true;
      story.rhythmScore = r.score;
    } else {
      // Free play also counts toward the talent show.
      story.rhythmFinished = true;
      story.rhythmScore = Math.max(story.rhythmScore, r.score);
    }
    persistStory();
  }
  rhythmResult = `Finished! ${r.score} points · ${r.counts.Perfect} Perfect · best streak ${r.bestStreak}. +${reward.stars} ⭐ +${reward.coins} 🪙`;
  if (rhythmKind === 'battle') {
    const h = battleHype(evidence());
    rhythmResult += h.player > h.rival ? ' You won the friendly beat battle!' : ' Good try! Add more groove or catch more notes to win.';
  }
  if (rhythmKind === 'duel' && jam.active) {
    jam.setScore(r.score, true, rhythmDuelPlayer);
    const bot = jam.players.find(p => p.bot);
    if (bot) jam.setScore(botScore(r.notes.length), true, bot.id);
  }
  render();
}

// ---------- Parent zone ----------
function openParents(): void {
  gate.lock();
  parentPage = null;
  renderGate();
}
function closeParents(): void {
  gate.lock();
  parentPage = null;
  const modal = document.getElementById('modal');
  if (modal) modal.innerHTML = '';
}
function renderGate(error = ''): void {
  const modal = document.getElementById('modal')!;
  modal.innerHTML = `<div class="modal-backdrop"><div class="modal" role="dialog" aria-modal="true" aria-labelledby="gate-title">
    <h2 id="gate-title">Parents only</h2><p>Please solve this multiplication question to continue.</p>
    <form id="gate-form"><label class="gate-question" for="gate-answer">${gate.challenge.a} × ${gate.challenge.b} = ?</label>
    <input id="gate-answer" inputmode="numeric" autocomplete="off" aria-label="Answer" required>
    <p class="error" role="alert">${esc(error)}</p>
    <div class="row"><button type="button" data-act="parent-close">Cancel</button><button class="primary" type="submit">Unlock</button></div></form>
  </div></div>`;
  $<HTMLInputElement>('#gate-answer')?.focus();
}
function renderParentZone(): void {
  if (!gate.unlocked) return;
  const modal = document.getElementById('modal')!;
  modal.innerHTML = `<div class="modal-backdrop"><div class="modal parent-zone" role="dialog" aria-modal="true" aria-labelledby="parent-title">
    <div class="row between"><h2 id="parent-title">Parent Zone</h2><button data-act="parent-close">Close & Lock</button></div>
    <img class="publisher-logo" src="./level29-logo.png" alt="Level 29 ENT">
    <h3>Kids' Privacy & COPPA</h3>
    <p>Lil' Producer: Beat Lab is designed for children ages 4 and up. It has no ads, no tracking, no analytics, and no accounts. We do not collect personal information from children.</p>
    <p>The microphone and camera turn on only when the child chooses to use them. Microphone recordings, camera video, and music videos stay 100% on this device and are never uploaded. Friend Jam shares only beat patterns, preset cheers, scores, and game avatars between tabs on the same device.</p>
    <p>All unlockable items are earned through gameplay. There are no in-app purchases.</p>
    <p><strong>${PUBLISHER.name}</strong><br>${PUBLISHER.location}<br>Support: <a href="mailto:${PUBLISHER.email}">${PUBLISHER.email}</a></p>
    <div class="parent-links">
      <a class="button primary" href="${PUBLISHER.beta}" target="_blank" rel="noopener noreferrer">More Level 29 Games</a>
      <a class="button" href="${PUBLISHER.website}" target="_blank" rel="noopener noreferrer">Level 29 Entertainment Website</a>
      <button data-act="parent-page" data-page="privacy">Read Privacy Policy</button>
      <button data-act="parent-page" data-page="support">Read Support</button>
    </div>
    <div id="parent-details"></div>
    <h3>Delete local data</h3>
    <p class="muted">Remove saved beats, progress, and the current recording from this device.</p>
    <button class="danger" data-act="erase-data">Delete All Local Data</button>
  </div></div>`;
}

// ---------- Actions ----------
document.addEventListener('click', e => {
  const target = (e.target as HTMLElement).closest<HTMLElement>('[data-act]');
  if (!target || (target as HTMLButtonElement).disabled) return;
  void action(target.dataset.act!, target.dataset);
});

async function action(act: string, d: DOMStringMap): Promise<void> {
  const scope = d.scope;
  const p = scopedProject(scope);
  try {
    switch (act) {
      case 'go': {
        const next = d.view as View;
        if (next === 'rhythm') { rhythmKind = 'free'; rhythm = null; rhythmResult = ''; }
        await navigate(next); break;
      }
      case 'quick': enter(d.place!); break;
      case 'enter': enter(d.place as BuildingId); break;
      case 'skate': skate = !skate; render(); break;
      case 'parents': openParents(); break;
      case 'parent-close': closeParents(); break;
      case 'parent-page': {
        if (!gate.unlocked) break;
        parentPage = d.page === 'support' ? 'support' : 'privacy';
        const el = document.getElementById('parent-details');
        if (el) el.innerHTML = parentPage === 'privacy'
          ? '<div class="details"><h3>Privacy Policy</h3><p>All projects, avatar choices, game progress, audio recordings, and videos are stored locally. Vocal and video recordings remain in memory until you save or export them yourself. Uninstalling the app or clearing its data removes local projects. Contact admin@level29ent.com with privacy questions.</p></div>'
          : '<div class="details"><h3>Support</h3><p>For help, a grown-up can email admin@level29ent.com. If recording does not work, check the microphone and camera permissions in your device settings.</p></div>';
        break;
      }
      case 'erase-data': {
        if (!gate.unlocked) break;
        if (!confirm('Delete all saved beats and game progress on this device?')) break;
        await stopAll();
        jam.leave();
        projects.clearAll(); progress.reset(); townStore.reset();
        vocal = null;
        if (videoURL) URL.revokeObjectURL(videoURL);
        videoURL = ''; videoBlob = null;
        project = createProject(); story = newEvidence(project, section);
        store.removeItem('lilproducer.story.v1');
        closeParents(); render(); toast('All local data deleted.');
        break;
      }
      case 'play': {
        const owner = scope === 'lesson' ? 'lesson' : scope === 'friends' ? 'friends' : view === 'friends' ? 'friends' : 'studio';
        if (transport.owner === owner) { transport.stop(); updateTransportUI(); break; }
        if (owner === 'lesson') {
          const full = lessonId === 'song';
          await playProject(lesson.project, 'lesson', full ? 'song' : 'loop', full ? 'intro' : 'verse', completed => {
            if (completed && full) { lesson.songPlayed = true; checkLesson(); if (view === 'school') render(); }
          });
        } else if (owner === 'friends') {
          await playProject(jam.project, 'friends', 'loop', jamSection);
        } else {
          countedBars = new Set();
          await playProject(project, 'studio', mode(), section, completed => {
            if (completed && songMode) { story.songPlayed = true; persistStory(); }
          });
        }
        break;
      }
      case 'stop': transport.stop(); updateTransportUI(); break;
      case 'section': {
        const s = d.section as Section;
        if (scope === 'lesson') lessonSection = s;
        else if (scope === 'friends') {
          jamSection = s;
          if (transport.owner === 'friends') await playProject(jam.project, 'friends', 'loop', jamSection);
        } else {
          if (videoStatus !== 'idle' || vocalStatus !== 'idle') break;
          section = s;
          if (transport.owner === 'studio') await playProject(project, 'studio', mode(), section);
        }
        render(); break;
      }
      case 'genre': {
        const g = d.genre as Genre;
        if (!progress.ownsGenre(g)) { toast('Unlock this sound pack in My Studio with earned Stars and Coins.'); break; }
        project.genre = g;
        project.bpm = PACKS[g].bpm;
        project.swing = PACKS[g].swing;
        changed(); render();
        toast(PACKS[g].name + ' sounds selected. Your pattern stays the same.');
        break;
      }
      case 'song-mode':
        if (videoStatus !== 'idle' || vocalStatus !== 'idle') break;
        if (!songMode && !project.arrangement.length) { toast('Add a section to your song arrangement first.'); break; }
        songMode = !songMode;
        if (transport.playing) transport.stop();
        render(); break;
      case 'harmony':
        setHarmony(project, project.harmony === 'minor' ? 'major' : 'minor');
        brush = null; changed(); render(); break;
      case 'clear-section':
        project.sections[section] = emptyPattern();
        project.bonus[section] = Array(16).fill(null);
        changed(); render(); break;
      case 'select-track': {
        selectedTrack = d.track as Track;
        brush = null;
        void transport.pad(p, selectedTrack, defaultNotes(selectedTrack, 0, p.harmony));
        if (scope === 'studio') render();
        break;
      }
      case 'brush': {
        brush = d.note === 'default' ? null : d.note === 'chord' ? 'chord' : Number(d.note);
        const notes = chosenNotes(project, selectedTrack, 0);
        void transport.pad(project, selectedTrack, notes);
        render(); break;
      }
      case 'step': {
        const t = d.track as Track, i = Number(d.step);
        if (scope === 'friends') { jam.toggle(jamSection, t, i); break; }
        const sec = scope === 'lesson' ? (lessonId === 'song' ? lessonSection : 'verse') : section;
        if (scope === 'lesson' && lessonId === 'melody' && lesson.stage === 2 && t === 'piano' && !p.sections[sec][t][i]) {
          p.sections[sec][t][i] = [...chordAt(i).notes];
        } else {
          const notes = chosenNotes(p, t, i);
          toggleStep(p, sec, t, i, notes);
        }
        const cell = p.sections[sec][t][i];
        if (cell) void transport.pad(p, t, cell);
        if (scope === 'lesson') checkLesson(); else changed();
        render(); break;
      }
      case 'pad': {
        const t = d.track as Track;
        const st = transport.state();
        const i = st.position?.step ?? 0;
        void transport.pad(p, t, scope === 'studio' && selectedTrack === t ? chosenNotes(p, t, i) : defaultNotes(t, i, p.harmony));
        break;
      }
      case 'bonus-select':
        bonusBrush = d.sample as BonusSample;
        await playBonusLive(bonusBrush);
        render(); break;
      case 'bonus-step': {
        const i = Number(d.step);
        const row = project.bonus[section];
        if (row[i]) row[i] = null;
        else {
          bonusBrush ??= townStore.samples()[0] ?? null;
          row[i] = bonusBrush;
          if (bonusBrush) await playBonusLive(bonusBrush);
        }
        changed(); render(); break;
      }
      case 'studio-tap': {
        const now = performance.now();
        if (studioTaps.length && now - studioTaps[studioTaps.length - 1] > 2000) studioTaps = [];
        studioTaps.push(now);
        if (studioTaps.length > 6) studioTaps.shift();
        const bpm = tapTempo(studioTaps);
        if (bpm) { project.bpm = bpm; changed(); render(); }
        break;
      }
      case 'mute': case 'solo': {
        const t = d.track as Track;
        if (scope === 'lesson') {
          if (act === 'mute') setLessonMute(lesson, t); else setLessonSolo(lesson, t);
          transport.refreshMix(); checkLesson();
        } else {
          p.mixer[t][act] = !p.mixer[t][act];
          story.mixerChanged = true; persistStory(); changed();
        }
        render(); break;
      }
      case 'arr-add': {
        if (p.arrangement.length >= 12) { toast('A song can have up to 12 sections.'); break; }
        p.arrangement.push(d.section as Section);
        if (scope === 'lesson') { lesson.songPlayed = false; checkLesson(); } else changed();
        render(); break;
      }
      case 'arr-remove': case 'arr-left': {
        const i = Number(d.index);
        if (act === 'arr-remove') p.arrangement.splice(i, 1);
        else if (i > 0) [p.arrangement[i - 1], p.arrangement[i]] = [p.arrangement[i], p.arrangement[i - 1]];
        if (scope === 'lesson') {
          lesson.songPlayed = false;
          if (transport.owner === 'lesson') transport.stop();
          checkLesson();
        } else {
          if (!p.arrangement.length) songMode = false;
          changed();
        }
        render(); break;
      }
      case 'save-open': document.getElementById('save-card')?.scrollIntoView({ behavior: 'smooth' }); break;
      case 'save': {
        const name = $<HTMLInputElement>('#project-name')?.value ?? project.name;
        project.name = name.trim().slice(0, 40) || 'My Beat';
        projects.save(Number(d.slot), project, project.name);
        changed(); render(); toast('Beat saved on this device!'); break;
      }
      case 'load': {
        const loaded = projects.load(Number(d.slot));
        if (loaded) {
          if (!progress.ownsGenre(loaded.genre)) loaded.genre = 'hiphop';
          transport.stop(); project = loaded; changed(); render(); toast('Beat loaded!');
        }
        break;
      }
      case 'delete': projects.delete(Number(d.slot)); render(); toast('Saved beat deleted.'); break;
      case 'new-project':
        transport.stop();
        project = createProject(project.genre);
        for (const s of SECTIONS) project.sections[s] = emptyPattern();
        project.name = 'My New Beat';
        changed(); render(); break;
      case 'export-beat': case 'export-full': {
        if (exporting) break;
        exporting = true; render();
        try {
          await exportWAV({
            project, mode: mode(), section,
            vocal: act === 'export-full' ? vocal : null, voiceMode, balance,
          });
          toast('WAV audio saved to your device.');
        } catch (err) { toast((err as Error).message || 'Could not export audio.'); }
        exporting = false; render(); break;
      }
      case 'lesson':
        transport.stop();
        lessonId = d.lesson as LessonId;
        lesson = createLessonState(lessonId);
        lessonSection = 'intro';
        if (lessonId !== 'song') lessonSection = 'verse';
        lessonUsedHelp = false;
        brush = null;
        render(); break;
      case 'lesson-tempo': {
        const bpm = Number(d.bpm);
        lesson.project.bpm = bpm;
        lesson.project.genre = bpm === 75 ? 'rnb' : bpm === 115 ? 'pop' : bpm === 140 ? 'trap' : 'hiphop';
        if (!lesson.heardTempos.includes(bpm)) lesson.heardTempos.push(bpm);
        await playProject(lesson.project, 'lesson', 'loop', 'verse');
        checkLesson(); render(); break;
      }
      case 'lesson-tap':
        recordTap(lesson, performance.now());
        checkLesson(); render(); break;
      case 'lesson-note': {
        const t: Track = lessonId === 'bass' ? 'bass' : 'synth';
        const i = Number(d.note);
        const n = availableNotes(t, 0, lesson.project.harmony)[i];
        brush = i;
        selectedTrack = t;
        if (lessonId === 'melody') lesson.playedNotes.push(n);
        void transport.pad(lesson.project, t, [n]);
        checkLesson(); render(); break;
      }
      case 'lesson-chord': {
        const i = Number(d.step);
        lesson.project.sections.verse.piano[i] = [...chordAt(i).notes];
        void transport.pad(lesson.project, 'piano', chordAt(i).notes);
        checkLesson(); render(); break;
      }
      case 'lesson-song':
        if (!lesson.project.arrangement.length) { toast('Add Intro, Verse, and Hook first.'); break; }
        await playProject(lesson.project, 'lesson', 'song', 'intro', completed => {
          if (completed) { lesson.songPlayed = true; checkLesson(); if (view === 'school') render(); }
        });
        break;
      case 'lesson-help':
        lessonUsedHelp = true;
        demonstrateStage(lessonId, lesson);
        checkLesson(); render(); break;
      case 'lesson-use':
        project = clone(lesson.project);
        if (!project.arrangement.length) project.arrangement = ['intro', 'verse', 'hook'];
        section = 'verse';
        changed(); await navigate('studio'); break;
      case 'vocal-record': await startVocal(); break;
      case 'vocal-stop': finishVocal(); break;
      case 'vocal-play': await reviewVocal(); break;
      case 'vocal-clear':
        transport.stop(); vocal = null; videoAudio = 'beat';
        vocalMessage = 'Take cleared. Record a new one anytime.'; render(); break;
      case 'vocal-practice': {
        const ctx = await transport.ensure();
        const duration = mode() === 'song' ? arrangementDuration(project, 'song') : barDuration(project.bpm) * vocalBars;
        vocal = createPracticeTake(ctx, project, mode(), section, duration);
        story.vocal = true; persistStory();
        vocalMessage = 'Practice vocal ready. This synthesized sound did not use your microphone.';
        render(); break;
      }
      case 'voice':
        voiceMode = d.voice as VoiceMode; transport.setVoice(voiceMode); render(); break;
      case 'camera':
        if (camera.stream) { camera.stop(); videoMessage = 'Stage Avatar mode is on.'; }
        else {
          const result = await camera.start();
          videoMessage = result.message;
          if (view !== 'video') camera.stop();
        }
        render(); break;
      case 'video-preview': await previewVideo(); break;
      case 'video-record': await startVideo(); break;
      case 'video-stop': await finishVideo(); break;
      case 'video-save':
        if (videoBlob) downloadBlob(videoBlob, 'lil-producer-music-video.' + videoExtension(videoBlob.type));
        break;
      case 'theme': theme = d.theme as StageTheme; render(); break;
      case 'video-audio':
        videoAudio = d.audio === 'vocal' && vocal ? 'vocal' : 'beat';
        if (transport.owner === 'video') transport.stop();
        render(); break;
      case 'character':
        progress.selectCharacter(d.character as CharacterId);
        town.refreshNPCs(); jam.updateLook(playerLook(progress)); render();
        toast(ch().name + ': ' + ch().quote); break;
      case 'companion':
        progress.toggleCompanion(d.character as CharacterId); render(); break;
      case 'skin-tone':
        progress.setAvatar({ skin: d.skin as typeof SKIN_TONES[number]['id'] });
        jam.updateLook(playerLook(progress)); render(); break;
      case 'hair':
        progress.setAvatar({ hair: d.hair as typeof HAIRSTYLES[number]['id'] });
        jam.updateLook(playerLook(progress)); render(); break;
      case 'avatar-reset': progress.resetAvatar(); jam.updateLook(playerLook(progress)); render(); break;
      case 'signature': {
        const c = ch();
        // Signature vibes are free to try, including DJ Jingles' Afro-Bounce.
        project = createProject(c.genre);
        if (!progress.ownsGenre(c.genre)) {
          const item = SHOP.find(i => i.genre === c.genre);
          if (item) { progress.data.owned.push(item.id); progress.save(); }
        }
        changed(); await navigate('studio');
        toast(c.name + "'s signature beat is ready!");
        break;
      }
      case 'buy':
        if (progress.buy(d.item!)) { toast('Unlocked! Enjoy your new item 🎉'); render(); }
        else toast('Earn more Stars and Coins by playing.');
        break;
      case 'equip': progress.equip(d.item!); jam.updateLook(playerLook(progress)); render(); break;
      case 'use-pack':
        project.genre = d.genre as Genre; changed(); await navigate('studio'); break;
      case 'chapter': {
        const id = Number(d.chapter);
        if (isChapterUnlocked(progress, id)) { chapter = id; render(); }
        break;
      }
      case 'story-listen':
        countedBars = new Set();
        await playProject(project, 'studio', 'loop', section);
        toast('Listen to your groove for 4 bars!');
        break;
      case 'story-song':
        if (!project.arrangement.length) { toast('Add song sections in the Beat Studio first.'); break; }
        await playProject(project, 'studio', 'song', section, completed => {
          if (completed) { story.songPlayed = true; persistStory(); if (view === 'story') render(); }
        });
        break;
      case 'chapter-complete':
        if (completeChapter(progress, chapter, evidence())) {
          toast('🏆 ' + CHAPTERS[chapter - 1].reward + ' earned!');
          // Reset chapter-specific evidence for the next chapter.
          story = newEvidence(project, section);
          persistStory();
          render();
        }
        break;
      case 'rhythm-start': await startRhythm((d.kind as typeof rhythmKind) || 'free'); break;
      case 'battle': await startRhythm('battle'); break;
      case 'rhythm-stop':
        rhythmRunning = false; transport.stop(); rhythmResult = 'Game stopped. Try again whenever you like!'; render(); break;
      case 'jam-mode': jamMode = d.mode as JamMode; render(); break;
      case 'jam-create': friendMessage = ''; jamSection = section; jam.create(jamMode, project, playerLook(progress)); render(); break;
      case 'jam-local': friendMessage = ''; jamSection = section; jam.create(jamMode, project, playerLook(progress), true); render(); break;
      case 'code-letter': if (joinCode.length < 4) joinCode += d.letter!; render(); break;
      case 'code-clear': joinCode = ''; render(); break;
      case 'jam-join': {
        const code = normalizeRoomCode(joinCode);
        if (isValidRoomCode(code)) { jamSection = 'hook'; jam.join(code, jamMode, project, playerLook(progress)); joinCode = ''; render(); }
        break;
      }
      case 'jam-leave': transport.stop(); jam.leave(); render(); break;
      case 'jam-add': {
        const ids = CHARACTER_IDS.filter(id => !jam.players.some(p => p.look.id === id));
        const id = ids[0] ?? 'lil';
        jam.addLocalPlayer({ id, avatar: { ...CHARACTERS[id].avatar }, loadout: { ...playerLook(progress).loadout, hat: 'hat-classic', headphones: 'phones-classic', shades: 'shades-none', jacket: 'jacket-classic', accessory: 'acc-none' } });
        break;
      }
      case 'jam-select': jam.selectLocalPlayer(d.player!); break;
      case 'jam-bot': jam.addBot(crewLook(progress, rivalFor(progress.data.selectedCharacter))); break;
      case 'emote': jam.emote(d.emote!); break;
      case 'jam-copy':
        project = clone(jam.project);
        if (!progress.ownsGenre(project.genre)) project.genre = 'hiphop';
        changed(); await navigate('studio'); break;
      case 'duel-start': await startRhythm('duel'); break;
      case 'jam-round': jam.newRound(); break;
    }
  } catch (err) {
    console.error(err);
    toast((err as Error).message || 'Something went wrong. Please try again.');
  }
}

async function playBonusLive(sample: BonusSample): Promise<void> {
  const ctx = await transport.ensure();
  playBonus(ctx, transport.master!, sample, ctx.currentTime + .01, project.harmony);
}

document.addEventListener('submit', e => {
  const form = e.target as HTMLFormElement;
  if (form.id !== 'gate-form') return;
  e.preventDefault();
  const answer = $<HTMLInputElement>('#gate-answer')?.value ?? '';
  if (gate.submit(answer)) renderParentZone();
  else renderGate('That answer is not correct. Try this new question.');
});

document.addEventListener('input', e => {
  const el = e.target as HTMLInputElement;
  const kind = el.dataset.input;
  if (!kind) return;
  const value = Number(el.value);
  const scope = el.dataset.scope;
  const p = scopedProject(scope);
  let display = String(value);
  if (kind === 'tempo') {
    p.bpm = clampBpm(value);
    display = p.bpm + ' BPM';
    if (scope === 'lesson') {
      if (p.bpm === 100 && !lesson.heardTempos.includes(100)) lesson.heardTempos.push(100);
      const before = lesson.stage;
      checkLesson();
      if (before !== lesson.stage) { render(); return; }
    } else changed();
  } else if (kind === 'swing') {
    project.swing = value / 100; display = value + '%'; changed();
  } else if (kind === 'mix') {
    const t = el.dataset.track as Track;
    if (scope === 'lesson') {
      setLessonVolume(lesson, t, value / 100);
      transport.refreshMix();
      const before = lesson.stage;
      checkLesson();
      if (before !== lesson.stage) { render(); return; }
    } else {
      project.mixer[t].volume = value / 100;
      story.mixerChanged = true; persistStory(); changed();
    }
    const out = el.parentElement?.querySelector('output');
    if (out) out.textContent = String(value);
    return;
  } else if (kind === 'beat-balance' || kind === 'vocal-balance') {
    if (kind === 'beat-balance') balance.beat = value / 100; else balance.vocal = value / 100;
    transport.setBalance(balance);
    display = value + '%';
  } else return;
  const out = el.closest('.control')?.querySelector('output');
  if (out) out.textContent = display;
});
document.addEventListener('change', e => {
  const el = e.target as HTMLSelectElement;
  if (el.dataset.input === 'bars') {
    project.bars = Number(el.value); transport.stop(); changed();
  } else if (el.dataset.input === 'vocal-bars') vocalBars = Number(el.value);
});

// ---------- Keyboard and pointer controls ----------
const keys = new Set<string>();
document.addEventListener('keydown', e => {
  const target = e.target as HTMLElement;
  if (target.closest('input, select, textarea') || document.getElementById('modal')?.childElementCount) {
    if (e.key === 'Escape') closeParents();
    return;
  }
  const k = e.key.toLowerCase();
  if (view === 'town' && ['arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'w', 'a', 's', 'd'].includes(k)) {
    e.preventDefault(); keys.add(k);
  } else if (view === 'rhythm' && !e.repeat) {
    const lane = LANES.findIndex(l => l.key === k);
    if (lane >= 0) { e.preventDefault(); hitLane(lane as Lane); }
  } else if ((view === 'studio' || view === 'friends') && !e.repeat) {
    const t = TRACKS.find(t => TRACK_INFO[t].key === k);
    if (t) void transport.pad(view === 'friends' ? jam.project : project, t, defaultNotes(t, 0, project.harmony));
  }
});
document.addEventListener('keyup', e => keys.delete(e.key.toLowerCase()));
window.addEventListener('blur', () => { keys.clear(); town.input = { x: 0, y: 0 }; });

function bindDynamic(): void {
  const canvas = document.getElementById('town-canvas') as HTMLCanvasElement | null;
  if (canvas) {
    canvas.addEventListener('pointerdown', e => {
      const r = canvas.getBoundingClientRect();
      const p = { x: (e.clientX - r.left) / r.width * WORLD.width, y: (e.clientY - r.top) / r.height * WORLD.height };
      const b = buildingAtPoint(p);
      if (b) { enter(b.id); return; }
      const npc = nearbyNPC(p, town.npcs, 45);
      town.walkTo(npc ? { x: npc.x, y: npc.y } : p);
    });
  }
  const joy = document.getElementById('joystick');
  if (joy) {
    const knob = joy.querySelector('.knob') as HTMLElement;
    let pointer: number | null = null;
    const move = (e: PointerEvent) => {
      const r = joy.getBoundingClientRect();
      let x = (e.clientX - r.left - r.width / 2) / (r.width / 2);
      let y = (e.clientY - r.top - r.height / 2) / (r.height / 2);
      const len = Math.hypot(x, y);
      if (len > 1) { x /= len; y /= len; }
      town.input = { x, y };
      knob.style.transform = `translate(${x * 32}px,${y * 32}px)`;
    };
    const end = () => { pointer = null; town.input = { x: 0, y: 0 }; knob.style.transform = ''; };
    joy.addEventListener('pointerdown', e => { pointer = e.pointerId; joy.setPointerCapture(e.pointerId); move(e); });
    joy.addEventListener('pointermove', e => { if (e.pointerId === pointer) move(e); });
    joy.addEventListener('pointerup', end);
    joy.addEventListener('pointercancel', end);
    joy.addEventListener('lostpointercapture', end);
  }
  document.querySelectorAll<HTMLElement>('.lane-button').forEach(btn => {
    btn.addEventListener('pointerdown', e => { e.preventDefault(); hitLane(Number(btn.dataset.lane) as Lane); });
    btn.addEventListener('keydown', e => {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); hitLane(Number(btn.dataset.lane) as Lane); }
    });
  });
  document.querySelectorAll<HTMLElement>('.emote-bubble').forEach(b => {
    const id = b.closest<HTMLElement>('[data-player]')?.dataset.player;
    const em = id ? emotes.get(id) : undefined;
    if (em && em.until > Date.now()) { b.textContent = em.text; b.classList.add('show'); }
  });
}

// ---------- Animation loop ----------
function updateTransportUI(): void {
  const st = transport.state();
  document.querySelectorAll<HTMLButtonElement>('.transport .play').forEach(b => {
    const owner = view === 'school' ? 'lesson' : view === 'friends' ? 'friends' : 'studio';
    b.textContent = st.playing && st.owner === owner ? '■ Stop' : '▶ Play';
  });
  const step = st.position?.step ?? -1;
  const key = st.owner + ':' + step + ':' + (st.position?.section ?? '');
  if (key !== lastStepKey || !st.playing) {
    document.querySelectorAll('.step.playing, .count.playing').forEach(el => el.classList.remove('playing', 'current'));
    if (step >= 0) {
      document.querySelectorAll(`.step[data-step="${step}"], .count[data-col="${step}"]`).forEach(el => el.classList.add('playing'));
    }
    document.querySelectorAll('[data-light]').forEach(el => el.classList.toggle('lit', step >= 0 && Number((el as HTMLElement).dataset.light) === Math.floor(step / 4) + 1));
    document.querySelectorAll('[data-arr]').forEach(el => el.classList.toggle('playing', st.playing && (view === 'school' ? lessonId === 'song' : songMode) && Number((el as HTMLElement).dataset.arr) === st.position?.slot));
    const now = document.getElementById('now-playing');
    if (now) now.textContent = st.playing ? (st.position ? 'Playing ' + SECTION_NAMES[st.position.section] : 'Starting…') : 'Ready to make music';
    lastStepKey = key;
  }
}

function roundRect(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number, fill: string) {
  c.beginPath(); c.roundRect(x, y, w, h, r); c.fillStyle = fill; c.fill();
}
function drawTown(c: CanvasRenderingContext2D): void {
  const w = WORLD.width, h = WORLD.height;
  c.fillStyle = '#8edb9b'; c.fillRect(0, 0, w, h);
  // Paths
  c.fillStyle = '#fff0c9';
  c.fillRect(0, 300, w, 125);
  c.fillRect(440, 0, 125, h);
  roundRect(c, 130, 245, 745, 190, 50, '#fff0c9');
  // Park
  c.fillStyle = '#6fcf83'; c.beginPath(); c.ellipse(465, 110, 150, 95, 0, 0, Math.PI * 2); c.fill();
  const tree = (x: number, y: number, s = 1) => {
    c.fillStyle = '#9b6844'; c.fillRect(x - 7 * s, y, 14 * s, 30 * s);
    c.fillStyle = '#3fae70'; c.beginPath(); c.arc(x, y - 8 * s, 29 * s, 0, Math.PI * 2); c.fill();
    c.fillStyle = '#55c982'; c.beginPath(); c.arc(x - 9 * s, y - 17 * s, 15 * s, 0, Math.PI * 2); c.fill();
  };
  [[350, 80], [390, 175], [555, 65], [580, 180], [35, 45], [970, 40], [40, 680], [960, 680], [300, 520]].forEach(([x, y]) => tree(x, y));
  // Skate spot
  roundRect(c, 535, 555, 120, 125, 18, '#b9b4df');
  c.fillStyle = '#8d83c6';
  c.beginPath(); c.moveTo(545, 660); c.quadraticCurveTo(595, 660, 610, 590); c.lineTo(645, 590); c.lineTo(645, 660); c.closePath(); c.fill();
  // Record alley
  roundRect(c, 315, 600, 95, 95, 12, '#e8b8a0');
  c.fillStyle = '#493b62'; c.beginPath(); c.arc(335, 680, 15, 0, Math.PI * 2); c.fill();
  c.fillStyle = '#ff8fab'; c.beginPath(); c.arc(335, 680, 5, 0, Math.PI * 2); c.fill();

  c.textAlign = 'center'; c.textBaseline = 'middle';
  const label = (text: string, x: number, y: number, size = 16, color = '#294d3c') => {
    c.font = `800 ${Math.round(size * 1.35)}px ui-rounded, Nunito, sans-serif`; c.fillStyle = color; c.fillText(text, x, y);
  };
  label('PARK', 465, 45);
  label('SKATE SPOT', 595, 700, 14);
  label('RECORD ALLEY', 362, 585, 14);

  // Fountain
  c.fillStyle = '#e7e0ff'; c.beginPath(); c.arc(500, 360, 65, 0, Math.PI * 2); c.fill();
  c.fillStyle = '#62c9ef'; c.beginPath(); c.arc(500, 360, 51, 0, Math.PI * 2); c.fill();
  c.strokeStyle = '#d9f8ff'; c.lineWidth = 4;
  c.beginPath(); c.arc(500, 360, 20 + Math.sin(town.time * 3) * 5, 0, Math.PI * 2); c.stroke();
  c.fillStyle = '#fff'; c.beginPath(); c.arc(500, 360, 10, 0, Math.PI * 2); c.fill();

  for (const b of BUILDINGS) {
    roundRect(c, b.x + 6, b.y + 10, b.w, b.h, 18, 'rgba(30,60,50,.18)');
    roundRect(c, b.x, b.y, b.w, b.h, 18, b.color);
    roundRect(c, b.x - 8, b.y - 8, b.w + 16, 48, 16, b.roof);
    c.font = '42px sans-serif'; c.fillText(b.icon, b.x + b.w / 2, b.y + 70);
    const doorY = b.door.y > b.y + b.h ? b.y + b.h - 48 : b.y + b.h - 48;
    roundRect(c, b.x + b.w / 2 - 24, doorY, 48, 48, 12, '#fff8e9');
    c.fillStyle = b.roof; c.beginPath(); c.arc(b.x + b.w / 2 + 12, doorY + 26, 3, 0, Math.PI * 2); c.fill();
    label(b.name.length > 22 ? b.short : b.name, b.x + b.w / 2, b.y + 16, 20, '#fff');
    c.fillStyle = 'rgba(255,255,255,.85)';
    c.beginPath(); c.arc(b.door.x, b.door.y, 17 + Math.sin(town.time * 4) * 3, 0, Math.PI * 2); c.fill();
    label('★', b.door.x, b.door.y, 18, b.roof);
  }

  for (const cr of CRATES) {
    if (townStore.collected.includes(cr.id)) continue;
    const y = cr.y + Math.sin(town.time * 3 + cr.x) * 4;
    c.save(); c.shadowColor = cr.color; c.shadowBlur = 15;
    roundRect(c, cr.x - 19, y - 19, 38, 38, 8, cr.color);
    c.restore();
    c.strokeStyle = '#fff'; c.lineWidth = 3; c.strokeRect(cr.x - 13, y - 13, 26, 26);
    label('♪', cr.x, y + 1, 23, '#30245c');
  }

  const entities: { y: number; draw: () => void }[] = [];
  for (const n of town.npcs) {
    entities.push({ y: n.y, draw: () => {
      drawJester(c, crewLook(progress, n.id), n.x, n.y + 15, .36, town.time * 1.5, .45);
      const near = Math.hypot(town.player.x - n.x, town.player.y - n.y) < 150;
      const text = near ? CHARACTERS[n.id].quote : CHARACTERS[n.id].name;
      c.font = '800 14px ui-rounded, Nunito, sans-serif';
      c.font = '800 19px ui-rounded, Nunito, sans-serif';
      const tw = c.measureText(text).width + 18;
      roundRect(c, n.x - tw / 2, n.y - 100, tw, 27, 12, '#ffffff');
      label(text, n.x, n.y - 86, 14, '#30245c');
    } });
  }
  if (jam.active) {
    jam.players.filter(p => p.id !== jam.me).forEach((p, i) => {
      const x = town.player.x + (i % 2 ? -1 : 1) * (55 + Math.floor(i / 2) * 30);
      const y = town.player.y + 35;
      entities.push({ y, draw: () => {
        drawJester(c, p.look, x, y, .32, town.time * 1.5, .6);
        const em = emotes.get(p.id);
        const text = em && em.until > Date.now() ? em.text : p.name;
        c.font = '800 13px ui-rounded, Nunito, sans-serif';
        const tw = c.measureText(text).width + 16;
        roundRect(c, x - tw / 2, y - 100, tw, 25, 12, '#fff');
        label(text, x, y - 87, 13, '#30245c');
      } });
    });
  }
  entities.push({ y: town.player.y, draw: () => {
    if (skate) {
      roundRect(c, town.player.x - 28, town.player.y + 12, 56, 9, 5, '#ff6b8b');
      c.fillStyle = '#30245c';
      for (const dx of [-17, 17]) { c.beginPath(); c.arc(town.player.x + dx, town.player.y + 23, 4, 0, Math.PI * 2); c.fill(); }
    }
    drawJester(c, playerLook(progress), town.player.x, town.player.y + 13, .43, town.time * 2, town.moving ? .8 : .12);
  } });
  entities.sort((a, b) => a.y - b.y).forEach(e => e.draw());

  if (town.target) {
    c.strokeStyle = '#fff'; c.lineWidth = 3;
    c.beginPath(); c.arc(town.target.x, town.target.y, 12, 0, Math.PI * 2); c.stroke();
  }
  for (const p of particles) {
    c.globalAlpha = Math.max(0, p.life);
    c.fillStyle = p.color; c.fillRect(p.x, p.y, 7, 7);
  }
  c.globalAlpha = 1;
}

function drawRhythm(c: CanvasRenderingContext2D, canvas: HTMLCanvasElement): void {
  const w = canvas.width, h = canvas.height;
  c.fillStyle = '#171333'; c.fillRect(0, 0, w, h);
  const lw = w / 4, hitY = h - 75;
  LANES.forEach((l, i) => {
    c.fillStyle = i % 2 ? 'rgba(255,255,255,.035)' : 'rgba(255,255,255,.07)';
    c.fillRect(i * lw, 0, lw, h);
    c.fillStyle = l.color; c.globalAlpha = .25; c.fillRect(i * lw + 5, hitY - 25, lw - 10, 50); c.globalAlpha = 1;
    c.fillStyle = l.color; c.fillRect(i * lw, hitY - 2, lw, 4);
  });
  if (!rhythm) {
    drawJester(c, playerLook(progress), w / 2, h * .65, 1.1, performance.now() / 650, .5);
    return;
  }
  const st = transport.state();
  const elapsed = rhythmRunning ? st.elapsed : 0;
  const lookAhead = 1.6;
  if (rhythmRunning) {
    for (const n of rhythm.notes) {
      if (n.result) continue;
      const dt = n.time - elapsed;
      if (dt > lookAhead || dt < -.3) continue;
      const y = hitY - dt / lookAhead * (hitY + 20);
      c.fillStyle = LANES[n.lane].color;
      c.shadowColor = LANES[n.lane].color; c.shadowBlur = 14;
      roundRect(c, n.lane * lw + 18, y - 22, lw - 36, 44, 14, LANES[n.lane].color);
      c.shadowBlur = 0;
      c.fillStyle = '#211a40'; c.font = 'bold 24px sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
      c.fillText('♪', n.lane * lw + lw / 2, y);
    }
    c.textAlign = 'center'; c.textBaseline = 'middle';
    if (st.counting) {
      c.fillStyle = '#fff'; c.font = 'bold 100px sans-serif'; c.fillText(String(st.count || 1), w / 2, h / 2);
    } else if (rhythm.last && performance.now() - lastJudgmentTime < 700) {
      c.fillStyle = rhythm.last === 'Perfect' ? '#ffe066' : '#fff';
      c.font = 'bold 42px sans-serif'; c.fillText(rhythm.last, w / 2, h * .3);
    }
    drawJester(c, playerLook(progress), w - 55, 125, .43, elapsed * rhythmProject.bpm / 60, .7);
  }
}

function frame(now: number): void {
  const dt = (now - lastFrame) / 1000;
  lastFrame = now;
  const st = transport.state();

  if (st.playing && st.owner === 'studio' && st.position && !st.counting) {
    const bar = Math.floor(st.elapsed / barDuration(project.bpm));
    if (!countedBars.has(bar)) {
      countedBars.add(bar);
      // Count completed bars.
      const completed = bar;
      if (completed > story.listenedBars) {
        const pat = project.sections[section];
        if (activeSteps(pat, 'kick').length >= 2 && activeSteps(pat, 'snare').length >= 2 && activeSteps(pat, 'hat').length >= 4) {
          story.listenedBars = Math.min(4, completed);
          persistStory();
          if (view === 'story') render();
        }
      }
    }
  }

  if (view === 'town') {
    const manual = { x: 0, y: 0 };
    if (keys.has('arrowleft') || keys.has('a')) manual.x--;
    if (keys.has('arrowright') || keys.has('d')) manual.x++;
    if (keys.has('arrowup') || keys.has('w')) manual.y--;
    if (keys.has('arrowdown') || keys.has('s')) manual.y++;
    const joyActive = !!document.querySelector('#joystick .knob')?.getAttribute('style');
    if (keys.size) town.input = manual;
    else if (!joyActive) town.input = { x: 0, y: 0 };
    const events = town.update(dt);
    for (const ev of events) {
      if (ev.type === 'crate') {
        const cr = CRATES.find(c => c.id === ev.id)!;
        for (let i = 0; i < 40; i++) particles.push({
          x: cr.x, y: cr.y, vx: (Math.random() - .5) * 240, vy: (Math.random() - .5) * 240,
          life: 1, color: ['#ff6b8b', '#ffe066', '#55c8ff', '#a6f06e', '#a99bff'][i % 5],
        });
        void playBonusLive(cr.sample).catch(() => {});
        updateWallet();
        toast(`🎁 Found ${cr.sampleName}! +${cr.coins} Coins. Try it in Beat Studio!`);
        const pill = document.querySelector('.hero-line .pill');
        if (pill) pill.textContent = `🎁 ${townStore.collected.length}/${CRATES.length} crates`;
      }
    }
    const door = buildingAtDoor(town.player);
    const npc = nearbyNPC(town.player, town.npcs);
    const next: typeof townPrompt = door ? { type: 'door', id: door.id } : npc ? { type: 'npc', id: npc.id } : null;
    if (next?.type !== townPrompt?.type || next?.id !== townPrompt?.id) {
      townPrompt = next;
      const old = document.querySelector('.town-prompt');
      old?.remove();
      if (next) {
        const temp = document.createElement('div');
        temp.innerHTML = townHTML();
        const prompt = temp.querySelector('.town-prompt');
        if (prompt) document.querySelector('.town-card')?.insertBefore(prompt, document.querySelector('.town-controls'));
      }
    }
    particles = particles.filter(p => { p.life -= dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 200 * dt; return p.life > 0; });
    const canvas = document.getElementById('town-canvas') as HTMLCanvasElement | null;
    const c = canvas?.getContext('2d');
    if (c) drawTown(c);
  }

  if (view === 'vocal') {
    const canvas = document.getElementById('vocal-wave') as HTMLCanvasElement | null;
    const c = canvas?.getContext('2d');
    if (canvas && c) {
      const w = canvas.width, h = canvas.height;
      c.fillStyle = '#171333'; c.fillRect(0, 0, w, h);
      c.strokeStyle = vocalStatus === 'recording' ? '#ff6b8b' : '#55c8ff';
      c.lineWidth = 3; c.beginPath();
      let level = 0;
      if (recorder.analyser && vocalStatus !== 'idle') {
        const data = new Float32Array(recorder.analyser.fftSize);
        recorder.analyser.getFloatTimeDomainData(data);
        for (let i = 0; i < data.length; i++) {
          const x = i / (data.length - 1) * w, y = h / 2 + data[i] * h * .45;
          if (i === 0) c.moveTo(x, y); else c.lineTo(x, y);
          level += data[i] * data[i];
        }
        level = Math.sqrt(level / data.length);
      } else if (vocal) {
        const data = vocal.buffer.getChannelData(0);
        for (let x = 0; x < w; x++) {
          const start = Math.floor(x / w * data.length), end = Math.floor((x + 1) / w * data.length);
          let peak = 0;
          for (let i = start; i < end; i += Math.max(1, Math.floor((end - start) / 16))) peak = Math.max(peak, Math.abs(data[i]));
          c.moveTo(x, h / 2 - peak * h * .45); c.lineTo(x, h / 2 + peak * h * .45);
        }
      } else { c.moveTo(0, h / 2); c.lineTo(w, h / 2); }
      c.stroke();
      const meter = document.getElementById('vocal-level');
      if (meter) meter.style.width = Math.min(100, level * 400) + '%';
    }
    const count = document.getElementById('vocal-count');
    if (count) {
      const text = st.owner === 'vocal' && st.counting ? String(st.count || 1) : vocalStatus === 'recording' ? '● REC' : vocal ? '✓' : '🎤';
      if (count.textContent !== text) count.textContent = text;
      count.classList.toggle('recording', vocalStatus === 'recording');
    }
  }

  if (view === 'video') {
    const canvas = document.getElementById('stage-canvas') as HTMLCanvasElement | null;
    if (canvas) {
      const v = st.owner === 'video' ? activeVideoSource : videoSource();
      let spectrum: Uint8Array | null = null;
      if (transport.analyser && st.playing) {
        spectrum = new Uint8Array(transport.analyser.frequencyBinCount);
        transport.analyser.getByteFrequencyData(spectrum as Uint8Array<ArrayBuffer>);
      }
      drawStage(canvas, {
        theme, state: stageState(v.p, st.elapsed, v.m, v.s, st.playing && st.owner === 'video'),
        player: playerLook(progress), companions: progress.data.equippedCharacters.map(id => crewLook(progress, id)),
        video: camera.video, spectrum, effects: progress.data.effects,
        title: "Lil' Producer: Beat Lab", count: st.owner === 'video' && st.counting ? (st.count || 1) : 0,
      });
    }
    const indicator = document.getElementById('video-indicator');
    if (indicator) {
      indicator.hidden = videoStatus !== 'recording';
      if (videoStatus === 'recording') {
        const secs = (performance.now() - videoStarted) / 1000;
        indicator.querySelector('span')!.textContent = formatTimer(secs);
        if (secs >= 60) void finishVideo();
      }
    }
  }

  if (view === 'rhythm') {
    const canvas = document.getElementById('rhythm-canvas') as HTMLCanvasElement | null;
    const c = canvas?.getContext('2d');
    if (rhythm && rhythmRunning) {
      rhythm.update(st.elapsed);
      if (rhythm.last === 'Miss') lastJudgmentTime = lastJudgmentTime || performance.now();
      const score = document.getElementById('rhythm-score');
      if (score) score.textContent = String(rhythm.score);
      const streak = document.getElementById('rhythm-streak');
      if (streak) streak.textContent = String(rhythm.streak) + (rhythm.streak >= 4 ? ' ×' + rhythm.multiplier : '');
      const hype = document.getElementById('rhythm-hype');
      if (hype) hype.style.width = rhythm.hype + '%';
      if (st.elapsed >= rhythm.duration + .25) endRhythm();
    }
    if (c && canvas) drawRhythm(c, canvas);
  }
  updateTransportUI();
  requestAnimationFrame(frame);
}

window.addEventListener('pagehide', () => {
  projects.saveDraft(project);
  recorder.cancel(); camera.stop(); transport.stop(); jam.leave();
});
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    if (gate.unlocked) closeParents();
    if (vocalStatus !== 'idle') finishVocal();
    if (videoStatus === 'recording' || videoStatus === 'count') void finishVideo();
    camera.stop();
  }
});

render();
requestAnimationFrame(frame);

// Keep references to shared helpers available for type checking of unused UI utilities.
void [isAllowed, contentDuration, lessonUsedHelp, lessonSongCompleted, parentPage];
export type _UnusedLook = Look;
