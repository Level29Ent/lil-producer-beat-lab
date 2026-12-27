import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createProject, emptyPattern, barDuration, stepOffset } from '../src/engine/sequencer.ts';
import { MemoryStore } from '../src/engine/storage.ts';
import { ProgressStore, SHOP } from '../src/engine/studioRoom.ts';
import { chapterChecks, completeChapter, isChapterUnlocked, newEvidence, battleHype } from '../src/engine/storyMode.ts';
import { generateChart, judgeTiming, RhythmGame } from '../src/engine/rhythmDrop.ts';
import { stageState, pickVideoMimeType, videoExtension, formatTimer } from '../src/engine/musicVideo.ts';
import { BeatTown, BUILDINGS, CRATES, TownStore, buildingAtDoor, nearbyNPC, distance } from '../src/engine/beatTown.ts';
import { CHARACTER_IDS, rivalFor } from '../src/engine/characters.ts';
import { FriendJam, EMOTES, validateMessage, isValidRoomCode, type JamTransportFactory, type JamMessage } from '../src/engine/friendJam.ts';
import { DEFAULT_LOADOUT } from '../src/engine/studioRoom.ts';

const look = (id: typeof CHARACTER_IDS[number] = 'lil') => ({ id, avatar: { ...({ skin: 'brown', hair: 'twists' } as const) }, loadout: { ...DEFAULT_LOADOUT } });

test('story chapter 1 requires a four-bar drum groove', () => {
  const ps = new ProgressStore(new MemoryStore());
  const e = newEvidence(createProject(), 'hook');
  assert.equal(completeChapter(ps, 1, e), false);
  assert.equal(isChapterUnlocked(ps, 2), false);
  e.listenedBars = 4;
  assert.equal(completeChapter(ps, 1, e), true);
  assert.equal(completeChapter(ps, 1, e), false);
  assert.equal(isChapterUnlocked(ps, 2), true);
});
test('story chapters 2 through 5 validate their own requirements', () => {
  const mem = new MemoryStore(), ps = new ProgressStore(mem);
  const e = newEvidence(createProject(), 'hook');
  e.listenedBars = 4; completeChapter(ps, 1, e);
  assert.equal(completeChapter(ps, 2, e), false);
  e.rhythmFinished = true; e.rhythmScore = 300;
  assert.equal(completeChapter(ps, 2, e), true);
  assert.equal(completeChapter(ps, 3, e), false);
  e.battleFinished = true; e.rhythmScore = 600;
  assert.ok(battleHype(e).player > battleHype(e).rival);
  assert.equal(completeChapter(ps, 3, e), true);
  assert.equal(completeChapter(ps, 4, e), false);
  e.vocal = true; e.mixerChanged = true;
  assert.equal(completeChapter(ps, 4, e), true);
  assert.equal(completeChapter(ps, 5, e), false);
  e.songPlayed = true; e.videoRecorded = true;
  e.project.arrangement = ['hook'];
  assert.equal(completeChapter(ps, 5, e), false);
  e.project.arrangement = ['intro', 'verse', 'hook'];
  assert.equal(completeChapter(ps, 5, e), true);
  const restored = new ProgressStore(mem);
  assert.deepEqual(restored.data.completedChapters, [1, 2, 3, 4, 5]);
  assert.ok(restored.data.plaques.includes('Platinum Producer Trophy'));
  assert.ok(chapterChecks(5, e).every(c => c.done));
});
test('rhythm chart derives notes and timing from the user beat', () => {
  const p = createProject(); p.swing = 0;
  p.sections.verse = emptyPattern();
  p.sections.verse.kick[0] = [60];
  p.sections.verse.snare[4] = [60];
  p.sections.verse.hat[8] = [60];
  p.sections.verse.synth[12] = [72];
  const c = generateChart(p, 'verse', 4);
  assert.equal(c.length, 16);
  assert.deepEqual(c.slice(0, 4).map(n => n.lane), [0, 1, 2, 3]);
  assert.equal(c[5].time, barDuration(p.bpm) + stepOffset(4, p.bpm));
  p.sections.verse = emptyPattern();
  assert.equal(generateChart(p, 'verse').length, 0);
});
test('rhythm timing windows, combos, misses, and hype', () => {
  assert.equal(judgeTiming(.05), 'Perfect');
  assert.equal(judgeTiming(-.1), 'Great');
  assert.equal(judgeTiming(.2), 'Good');
  assert.equal(judgeTiming(.3), 'Miss');
  const p = createProject();
  const notes = generateChart(p, 'hook', 2);
  const g = new RhythmGame(notes, 10);
  for (const n of notes.slice(0, 5)) assert.equal(g.hit(n.lane, n.time), 'Perfect');
  assert.equal(g.score, 600);
  assert.equal(g.streak, 5);
  assert.equal(g.multiplier, 2);
  g.update(notes[5].time + .3);
  assert.equal(g.streak, 0);
  assert.equal(g.counts.Miss, 1);
  g.update(100);
  assert.ok(g.finished);
});
test('studio room purchases, locker loadout, and avatars persist', () => {
  const mem = new MemoryStore(), ps = new ProgressStore(mem);
  assert.equal(ps.buy('pack-retro'), false);
  ps.award(10, 300);
  assert.ok(ps.buy('pack-retro'));
  assert.ok(ps.buy('hat-gold'));
  assert.ok(ps.buy('shades-star'));
  assert.ok(ps.buy('skin-cyan'));
  assert.equal(ps.buy('hat-gold'), false);
  ps.selectCharacter('melody');
  ps.setAvatar({ skin: 'deep', hair: 'puffs' });
  const r = new ProgressStore(mem);
  assert.ok(r.ownsGenre('retro'));
  assert.equal(r.data.loadout.hat, 'hat-gold');
  assert.equal(r.data.loadout.shades, 'shades-star');
  assert.equal(r.data.skin, 'skin-cyan');
  assert.deepEqual(r.avatarFor(), { skin: 'deep', hair: 'puffs' });
  assert.equal(r.data.stars, 10 - 1 - 1);
  assert.equal(r.equip('hat-platinum'), false);
  assert.equal(SHOP.filter(i => i.kind === 'wearable' && !i.free).length, 14);
});
test('all five characters are freely selectable and battle rivals differ', () => {
  const ps = new ProgressStore(new MemoryStore());
  for (const id of CHARACTER_IDS) {
    ps.selectCharacter(id);
    assert.equal(ps.data.selectedCharacter, id);
    assert.notEqual(rivalFor(id), id);
  }
  assert.equal(ps.data.coins, 0);
});

test('music video stage animation follows BPM and drum hits', () => {
  const p = createProject(); p.bpm = 120; p.swing = 0;
  const a = stageState(p, 0, 'loop', 'hook');
  assert.equal(a.beat, 0); assert.equal(a.kick, 1);
  const b = stageState(p, .75, 'loop', 'hook');
  assert.equal(b.beat, 1.5); assert.equal(b.beatPhase, .5); assert.equal(b.step, 6);
  p.sections.hook.snare[4] = [60];
  assert.equal(stageState(p, .5, 'loop', 'hook').snare, 1);
  assert.equal(stageState(p, 0, 'loop', 'hook', false).pulse, 0);
});
test('video mime selection prefers supported formats', () => {
  assert.equal(pickVideoMimeType(t => t === 'video/webm;codecs=vp9,opus'), 'video/webm;codecs=vp9,opus');
  assert.equal(pickVideoMimeType(t => t === 'video/webm'), 'video/webm');
  assert.equal(pickVideoMimeType(t => t === 'video/mp4'), 'video/mp4');
  assert.equal(pickVideoMimeType(() => false), '');
  assert.equal(videoExtension('video/mp4'), 'mp4');
  assert.equal(videoExtension('video/webm'), 'webm');
  assert.equal(formatTimer(65), '1:05');
});

function townFixture() {
  const mem = new MemoryStore(), ps = new ProgressStore(mem), ts = new TownStore(mem);
  return { mem, ps, ts, town: new BeatTown(ts, ps) };
}
test('Beat Town detects building doorways', () => {
  const { town } = townFixture();
  for (const b of BUILDINGS) {
    town.player = { ...b.door };
    assert.equal(buildingAtDoor(town.player)?.id, b.id);
    assert.ok(town.update(.016).some(e => e.type === 'door' && e.id === b.id));
  }
  assert.equal(buildingAtDoor({ x: 420, y: 350 }), null);
});
test('Beat Town NPCs exclude the selected player and trigger proximity events', () => {
  const { town, ps } = townFixture();
  ps.selectCharacter('melody'); town.refreshNPCs();
  assert.equal(town.npcs.length, 4);
  assert.ok(!town.npcs.some(n => n.id === 'melody'));
  const n = town.npcs[0];
  town.player = { x: n.x, y: n.y };
  assert.equal(nearbyNPC(town.player, town.npcs)?.id, n.id);
  assert.ok(town.update(.016).some(e => e.type === 'npc' && e.id === n.id));
});
test('Beat Town tap-to-walk reaches a destination around obstacles', () => {
  const { town } = townFixture();
  town.walkTo({ x: 175, y: 250 });
  for (let i = 0; i < 300 && town.target; i++) town.update(.05);
  assert.ok(distance(town.player, { x: 175, y: 250 }) < 1);
});
test('Beat Town crates award coins and samples once and persist', () => {
  const { town, ps, ts, mem } = townFixture();
  assert.ok(CRATES.length >= 5);
  for (const c of CRATES) {
    town.player = { x: c.x, y: c.y };
    assert.ok(town.update(.016).some(e => e.type === 'crate' && e.id === c.id));
    town.update(.016);
  }
  assert.equal(ps.data.coins, CRATES.reduce((a, c) => a + c.coins, 0));
  assert.equal(ts.samples().length, CRATES.length);
  assert.deepEqual(new TownStore(mem).collected, ts.collected);
  assert.equal(new ProgressStore(mem).data.coins, ps.data.coins);
});

function network() {
  const listeners = new Map<string, Set<(m: unknown) => void>>();
  const sent: JamMessage[] = [];
  const factory: JamTransportFactory = code => {
    if (!listeners.has(code)) listeners.set(code, new Set());
    const set = listeners.get(code)!;
    let own: ((m: unknown) => void) | undefined;
    return {
      send(m) { sent.push(structuredClone(m)); for (const l of [...set]) if (l !== own) l(structuredClone(m)); },
      subscribe(l) { own = l; set.add(l); return () => { set.delete(l); }; },
      close() { if (own) set.delete(own); },
    };
  };
  return { factory, sent };
}
test('Friend Jam accepts only four-letter private room codes', () => {
  for (const c of ['ABCD', 'WXYZ']) assert.ok(isValidRoomCode(c));
  for (const c of ['ABC', 'ABCDE', 'AB12', 'abcd', '', null]) assert.equal(isValidRoomCode(c), false);
  const j = new FriendJam({}, network().factory);
  assert.throws(() => j.join('12', 'coop', createProject(), look()));
});
test('Friend Jam synchronizes a shared beat grid between players', () => {
  const n = network();
  const a = new FriendJam({}, n.factory), b = new FriendJam({}, n.factory);
  const code = a.create('coop', createProject(), look());
  b.join(code, 'coop', createProject(), look('melody'));
  assert.equal(a.players.length, 2); assert.equal(b.players.length, 2);
  const before = !!a.project.sections.hook.kick[1];
  b.toggle('hook', 'kick', 1);
  assert.equal(!!a.project.sections.hook.kick[1], !before);
  assert.deepEqual(a.project.sections, b.project.sections);
  assert.ok(b.emote('Fire Beat!'));
  assert.equal(b.emote('custom message'), false);
  a.leave(); assert.equal(b.active, false);
});
test('Friend Jam enforces room capacity and supports local play and duel bots', () => {
  const n = network();
  const host = new FriendJam({}, n.factory);
  const code = host.create('coop', createProject(), look());
  for (let i = 0; i < 5; i++) new FriendJam({}, n.factory).join(code, 'coop', createProject(), look());
  assert.equal(host.players.length, 4);
  const local = new FriendJam({}, n.factory);
  local.create('duel', createProject(), look(), true);
  assert.ok(local.addBot(look('jingles')));
  assert.equal(local.addLocalPlayer(look()), false);
  local.setScore(500, true);
  assert.equal(local.players[0].score, 500);
});
test('Friend Jam rejects custom names, chat, and media payloads', () => {
  const n = network();
  const j = new FriendJam({}, n.factory);
  j.create('coop', createProject(), look());
  const p = structuredClone(j.players[0]);
  assert.match(p.name, /^(Gold Jester|Neon Bell|Groove Star|Sunny Beat|Rainbow Rhythm|Happy Melody) #\d{2}$/);
  assert.equal(EMOTES.length, 6);
  assert.equal(validateMessage({ type: 'hello', sender: { ...p, name: 'My Real Name' }, mode: 'coop' }), null);
  assert.equal(validateMessage({ type: 'chat', sender: p.id, text: 'hello' }), null);
  assert.equal(validateMessage({ type: 'emote', sender: p.id, emote: 'hello' }), null);
  for (const field of ['audio', 'video', 'vocal', 'camera', 'stream']) {
    assert.equal(validateMessage({ type: 'hello', sender: { ...p, [field]: 'data' }, mode: 'coop' }), null);
    assert.equal(validateMessage({ type: 'state', sender: p.id, players: [p], project: { ...j.project, [field]: 'data' }, mode: 'coop', round: 0, revision: 0 }), null);
  }
  assert.ok(validateMessage({ type: 'hello', sender: p, mode: 'coop' }));
});
