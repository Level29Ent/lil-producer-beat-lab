import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  createProject, TRACKS, GENRES, PACKS, toggleStep, activeSteps, setHarmony, isAllowed, positionAt,
  timelineLength, stepOffset, stepDuration, trackGain, tapTempo, sanitizeProject, rhythmSteps, availableNotes,
} from '../src/engine/sequencer.ts';
import {
  LESSONS, createLessonState, advanceLesson, lessonChecks, demonstrateStage, isLessonComplete,
  recordTap, setLessonMute, setLessonSolo, setLessonVolume, type LessonId,
} from '../src/engine/lessons.ts';
import { encodeWAV, floatToPCM16, contentDuration, arrangementDuration } from '../src/engine/wavExport.ts';
import { assembleChunks, micErrorMessage } from '../src/engine/recorder.ts';
import { MemoryStore } from '../src/engine/storage.ts';
import { ProjectStore } from '../src/engine/projects.ts';

test('new projects contain eight 16-step tracks in three sections', () => {
  const p = createProject();
  assert.equal(TRACKS.length, 8);
  for (const s of ['intro', 'verse', 'hook'] as const) for (const t of TRACKS) assert.equal(p.sections[s][t].length, 16);
});
test('four original genre packs have distinct synthesis settings', () => {
  const base = ['hiphop', 'rnb', 'pop', 'trap'] as const;
  assert.deepEqual(base.map(g => PACKS[g].bpm), [92, 75, 115, 140]);
  assert.equal(new Set(base.map(g => JSON.stringify(PACKS[g].kick))).size, 4);
  for (const g of GENRES) assert.doesNotThrow(() => sanitizeProject(createProject(g)));
});
test('toggling steps adds and removes notes and rejects invalid indices', () => {
  const p = createProject();
  p.sections.verse.kick[0] = null;
  assert.equal(toggleStep(p, 'verse', 'kick', 0), true);
  assert.equal(toggleStep(p, 'verse', 'kick', 0), false);
  assert.throws(() => toggleStep(p, 'verse', 'kick', 16));
  assert.throws(() => toggleStep(p, 'verse', 'synth', 1, [61]));
});
test('tempo, swing, and tap tempo calculations', () => {
  assert.equal(stepDuration(120), .125);
  assert.equal(stepOffset(0, 120, .5), 0);
  assert.equal(stepOffset(1, 120, .5), .1875);
  assert.equal(stepOffset(2, 120, .5), .25);
  assert.equal(tapTempo([0, 500, 1000, 1500]), 120);
  assert.equal(tapTempo([0]), null);
});
test('harmony switching keeps all melodic notes in the selected scale', () => {
  const p = createProject();
  for (const h of ['major', 'minor', 'major'] as const) {
    setHarmony(p, h);
    for (const s of ['intro', 'verse', 'hook'] as const) for (const t of TRACKS)
      p.sections[s][t].forEach((c, i) => { if (c) assert.ok(isAllowed(t, i, c, h)); });
  }
  assert.deepEqual(availableNotes('bass', 0, 'minor'), [36, 39, 41, 43, 46, 48]);
});
test('song mode follows the arrangement and section lengths', () => {
  const p = createProject();
  p.bars = 2;
  assert.equal(timelineLength(p, 'song'), 96);
  assert.deepEqual([0, 16, 32, 64, 95].map(i => positionAt(p, i, 'song', 'verse').section), ['intro', 'intro', 'verse', 'hook', 'hook']);
  p.arrangement = ['hook', 'intro'];
  assert.equal(positionAt(p, 0, 'song', 'verse').section, 'hook');
  assert.equal(positionAt(p, 32, 'song', 'verse').section, 'intro');
  assert.equal(positionAt(p, 17, 'loop', 'intro').step, 1);
});
test('mixer respects volume, mute, and solo', () => {
  const p = createProject();
  p.mixer.kick.volume = .4;
  assert.equal(trackGain(p, 'kick'), .4);
  p.mixer.kick.solo = true;
  assert.equal(trackGain(p, 'snare'), 0);
  p.mixer.kick.mute = true;
  assert.equal(trackGain(p, 'kick'), 0);
});

test('lesson 1: tempo presets, slider, and tap tempo', () => {
  const s = createLessonState('tempo');
  assert.equal(advanceLesson('tempo', s), false);
  s.heardTempos = [75, 92, 115];
  advanceLesson('tempo', s); assert.equal(s.stage, 0);
  s.heardTempos.push(140); advanceLesson('tempo', s); assert.equal(s.stage, 1);
  s.project.bpm = 100; s.heardTempos.push(100); advanceLesson('tempo', s); assert.equal(s.stage, 2);
  [0, 500, 1000].forEach(t => recordTap(s, t));
  advanceLesson('tempo', s); assert.equal(s.stage, 2);
  recordTap(s, 1500); advanceLesson('tempo', s);
  assert.ok(isLessonComplete('tempo', s));
});
test('lesson 2: quarter, eighth, and sixteenth notes', () => {
  const s = createLessonState('counting');
  for (const [i, kind] of (['quarter', 'eighth', 'sixteenth'] as const).entries()) {
    s.project.sections.verse.hat = Array(16).fill(null);
    rhythmSteps(kind).forEach(n => s.project.sections.verse.hat[n] = [60]);
    advanceLesson('counting', s);
    assert.equal(s.stage, i + 1);
  }
  const bad = createLessonState('counting');
  bad.project.sections.verse.hat[1] = [60];
  assert.equal(lessonChecks('counting', bad)[0].done, false);
});
test('lesson 3: drum groove requires kick, snare, and hi-hat roll', () => {
  const s = createLessonState('drums'), p = s.project.sections.verse;
  p.kick[0] = [60]; p.kick[8] = [60];
  advanceLesson('drums', s); assert.equal(s.stage, 1);
  p.snare[4] = [60]; p.snare[12] = [60];
  advanceLesson('drums', s); assert.equal(s.stage, 2);
  [0, 4, 8, 12].forEach(i => p.hat[i] = [60]);
  advanceLesson('drums', s); assert.equal(s.stage, 2);
  p.hat[13] = [60]; p.hat[14] = [60];
  advanceLesson('drums', s); assert.ok(isLessonComplete('drums', s));
});
test('lesson 4: 808 must lock to kick and use different scale notes', () => {
  const s = createLessonState('bass'), p = s.project.sections.verse;
  p.bass[1] = [36];
  assert.ok(lessonChecks('bass', s).some(c => !c.done));
  p.bass[1] = null;
  [0, 8, 10].forEach(i => p.bass[i] = [36]);
  advanceLesson('bass', s); assert.equal(s.stage, 1);
  p.bass[8] = [43];
  advanceLesson('bass', s); assert.ok(isLessonComplete('bass', s));
});
test('lesson 5: pentatonic melody and C-major chord progression', () => {
  const s = createLessonState('melody');
  s.playedNotes = [72, 75, 79];
  advanceLesson('melody', s); assert.equal(s.stage, 1);
  [72, 75, 79, 84].forEach((n, i) => s.project.sections.verse.synth[i * 4] = [n]);
  advanceLesson('melody', s); assert.equal(s.stage, 2);
  assert.equal(s.project.harmony, 'major');
  demonstrateStage('melody', s);
  advanceLesson('melody', s); assert.ok(isLessonComplete('melody', s));
});
test('lesson 6: song arrangement and full playback', () => {
  const s = createLessonState('song');
  s.project.arrangement = ['hook', 'verse', 'intro'];
  advanceLesson('song', s); assert.equal(s.stage, 0);
  s.project.arrangement = ['intro', 'verse', 'hook'];
  advanceLesson('song', s); assert.equal(s.stage, 1);
  s.songPlayed = true;
  advanceLesson('song', s); assert.ok(isLessonComplete('song', s));
});
test('lesson 7: mixing, mute, solo, and balance', () => {
  const s = createLessonState('mixing');
  setLessonMute(s, 'hat'); setLessonMute(s, 'hat');
  advanceLesson('mixing', s); assert.equal(s.stage, 1);
  setLessonSolo(s, 'bass'); setLessonSolo(s, 'bass');
  advanceLesson('mixing', s); assert.equal(s.stage, 2);
  setLessonVolume(s, 'kick', .6);
  advanceLesson('mixing', s); assert.equal(s.stage, 2);
  setLessonVolume(s, 'bass', .5);
  advanceLesson('mixing', s); assert.ok(isLessonComplete('mixing', s));
});
test('all seven lessons start incomplete', () => {
  assert.equal(LESSONS.length, 7);
  for (const l of LESSONS) assert.equal(isLessonComplete(l.id as LessonId, createLessonState(l.id)), false);
});

function pcm(channels: number, length: number, sampleRate = 44100) {
  const data = Array.from({ length: channels }, (_, c) => Float32Array.from({ length }, (_, i) => Math.sin(i * .1 + c) * .5));
  return { sampleRate, numberOfChannels: channels, length, getChannelData: (c: number) => data[c] };
}
function verifyWav(buf: ArrayBuffer, channels: number, length: number, sr = 44100) {
  const v = new DataView(buf);
  const str = (o: number, n: number) => String.fromCharCode(...new Uint8Array(buf, o, n));
  assert.equal(str(0, 4), 'RIFF'); assert.equal(str(8, 4), 'WAVE');
  assert.equal(str(12, 4), 'fmt '); assert.equal(str(36, 4), 'data');
  assert.equal(v.getUint32(4, true), buf.byteLength - 8);
  assert.equal(v.getUint16(20, true), 1);
  assert.equal(v.getUint16(22, true), channels);
  assert.equal(v.getUint32(24, true), sr);
  assert.equal(v.getUint32(28, true), sr * channels * 2);
  assert.equal(v.getUint16(32, true), channels * 2);
  assert.equal(v.getUint16(34, true), 16);
  assert.equal(v.getUint32(40, true), length * channels * 2);
  assert.equal(buf.byteLength, 44 + length * channels * 2);
}
test('WAV encoder writes a valid beat-only stereo RIFF file', () => {
  const a = pcm(2, 1000);
  const wav = encodeWAV(a);
  verifyWav(wav, 2, 1000);
  assert.equal(new DataView(wav).getInt16(48, true), floatToPCM16(a.getChannelData(0)[1]));
});
test('WAV encoder writes a valid mixed beat and vocal file', () => {
  const beat = pcm(1, 480, 48000), vocal = pcm(1, 480, 48000);
  const mix = beat.getChannelData(0).map((x, i) => x * .8 + vocal.getChannelData(0)[i] * .3);
  const wav = encodeWAV({ sampleRate: 48000, numberOfChannels: 1, length: 480, getChannelData: () => mix });
  verifyWav(wav, 1, 480, 48000);
  assert.equal(new DataView(wav).getInt16(44 + 20, true), floatToPCM16(mix[10]));
});
test('PCM conversion clips, rounds, and handles invalid samples', () => {
  assert.equal(floatToPCM16(0), 0);
  assert.equal(floatToPCM16(1), 32767);
  assert.equal(floatToPCM16(-1), -32768);
  assert.equal(floatToPCM16(2), 32767);
  assert.equal(floatToPCM16(NaN), 0);
  assert.throws(() => encodeWAV(pcm(3, 10)));
});
test('export duration extends beat to cover longer vocal takes', () => {
  const p = createProject(); p.bpm = 120;
  assert.equal(arrangementDuration(p, 'loop'), 2);
  assert.equal(arrangementDuration(p, 'song'), 6);
  const vocal = { duration: 4 } as any;
  assert.equal(contentDuration({ project: p, mode: 'loop', vocal }), 4);
});
test('recorded audio chunks align to the beat and discard count-in audio', () => {
  const out = assembleChunks([{ time: 9, data: new Float32Array([1, 2, 3, 4]) }], 9.5, 10, 4);
  assert.deepEqual([...out], [3, 4]);
  assert.match(micErrorMessage({ name: 'NotAllowedError' }), /turned off/);
});
test('project storage saves, loads, and deletes six local slots', () => {
  const mem = new MemoryStore(), ps = new ProjectStore(mem);
  assert.equal(ps.list().length, 6);
  const p = createProject('trap');
  ps.save(0, p, 'Sunny Beat');
  p.bpm = 80;
  assert.equal(ps.load(0)!.bpm, 140);
  assert.equal(ps.load(0)!.name, 'Sunny Beat');
  ps.save(5, p);
  ps.delete(0);
  assert.equal(ps.load(0), null);
  assert.equal(ps.load(5)!.bpm, 80);
  assert.throws(() => ps.save(6, p));
  ps.saveDraft(p);
  assert.equal(ps.loadDraft()!.bpm, 80);
  mem.setItem('lilproducer.projects.v1', '{broken');
  assert.deepEqual(ps.list(), Array(6).fill(null));
  assert.ok(activeSteps(p.sections.hook, 'kick').length > 0);
});
