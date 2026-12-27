import { clone, createProject, sanitizeProject, TRACKS, SECTIONS, isAllowed, type Project, type Track, type Section } from './sequencer.ts';
import { CHARACTER_IDS } from './characters.ts';
import { DEFAULT_LOADOUT, HAIRSTYLES, SHOP, SKIN_TONES, WEAR_SLOTS, type CharacterId, type Loadout } from './studioRoom.ts';
import type { Look } from './avatar.ts';

export const EMOTES = ['Fire Beat!', 'Nice Drop!', "Let's Dance!", 'Remix!', 'Encore!', 'Hey!'] as const;
export type Emote = typeof EMOTES[number];
export type JamMode = 'coop' | 'duel';
const NAME_PREFIXES = ['Gold Jester', 'Neon Bell', 'Groove Star', 'Sunny Beat', 'Rainbow Rhythm', 'Happy Melody'];

export function isValidRoomCode(code: unknown): code is string {
  return typeof code === 'string' && /^[A-Z]{4}$/.test(code);
}
export function normalizeRoomCode(code: string): string { return code.trim().toUpperCase(); }
export function generateRoomCode(random: () => number = Math.random): string {
  const letters = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  return Array.from({ length: 4 }, () => letters[Math.floor(random() * letters.length)]).join('');
}
export function assignProducerName(random: () => number = Math.random): string {
  return `${NAME_PREFIXES[Math.floor(random() * NAME_PREFIXES.length)]} #${String(1 + Math.floor(random() * 99)).padStart(2, '0')}`;
}
export function isSafeName(name: unknown): name is string {
  return typeof name === 'string' && NAME_PREFIXES.some(p => name.startsWith(p + ' #')) && / #\d{2}$/.test(name);
}

export interface JamPlayer { id: string; name: string; look: Look; score: number; finished: boolean; bot: boolean; }
export type JamMessage =
  | { type: 'hello'; sender: JamPlayer; mode: JamMode }
  | { type: 'state'; sender: string; players: JamPlayer[]; project: Project; mode: JamMode; round: number; revision: number }
  | { type: 'toggle'; sender: string; section: Section; track: Track; step: number; on: boolean }
  | { type: 'emote'; sender: string; emote: Emote }
  | { type: 'score'; sender: string; score: number; finished: boolean; round: number }
  | { type: 'leave'; sender: string };

export interface JamTransport {
  send(message: JamMessage): void;
  subscribe(listener: (message: unknown) => void): () => void;
  close(): void;
}
export type JamTransportFactory = (code: string) => JamTransport;

export const broadcastTransport: JamTransportFactory = code => {
  if (typeof BroadcastChannel === 'undefined') return { send() {}, subscribe() { return () => {}; }, close() {} };
  const channel = new BroadcastChannel('lilproducer-jam-' + code);
  return {
    send(message) { channel.postMessage(message); },
    subscribe(listener) {
      const fn = (e: MessageEvent) => listener(e.data);
      channel.addEventListener('message', fn);
      return () => channel.removeEventListener('message', fn);
    },
    close() { channel.close(); },
  };
};

const obj = (v: unknown): v is Record<string, any> => typeof v === 'object' && v !== null && !Array.isArray(v);
function exact(v: Record<string, any>, keys: string[]): boolean {
  const own = Object.keys(v);
  return own.length === keys.length && own.every(k => keys.includes(k));
}
const safeId = (v: unknown): v is string => typeof v === 'string' && /^[a-zA-Z0-9-]{1,64}$/.test(v);

export function sanitizeLook(v: unknown): Look | null {
  if (!obj(v) || !exact(v, ['id', 'avatar', 'loadout']) || !CHARACTER_IDS.includes(v.id)) return null;
  if (!obj(v.avatar) || !exact(v.avatar, ['skin', 'hair']) || !obj(v.loadout)) return null;
  if (!SKIN_TONES.some(s => s.id === v.avatar.skin) || !HAIRSTYLES.some(h => h.id === v.avatar.hair)) return null;
  const loadout = { ...DEFAULT_LOADOUT };
  if (!exact(v.loadout, WEAR_SLOTS.map(s => s.id))) return null;
  for (const slot of WEAR_SLOTS) {
    const id = v.loadout[slot.id];
    if (!SHOP.some(i => i.id === id && i.slot === slot.id)) return null;
    loadout[slot.id] = id;
  }
  return { id: v.id, avatar: { skin: v.avatar.skin, hair: v.avatar.hair }, loadout };
}
function sanitizePlayer(v: unknown): JamPlayer | null {
  if (!obj(v) || !exact(v, ['id', 'name', 'look', 'score', 'finished', 'bot'])) return null;
  const look = sanitizeLook(v.look);
  if (!safeId(v.id) || !isSafeName(v.name) || !look || !Number.isFinite(v.score) || v.score < 0 || v.score > 1000000 ||
      typeof v.finished !== 'boolean' || typeof v.bot !== 'boolean') return null;
  return { id: v.id, name: v.name, look, score: v.score, finished: v.finished, bot: v.bot };
}

/** Strict allowlist: unknown message types and extra fields are rejected. */
export function validateMessage(v: unknown): JamMessage | null {
  if (!obj(v)) return null;
  try {
    switch (v.type) {
      case 'hello': {
        if (!exact(v, ['type', 'sender', 'mode'])) return null;
        const sender = sanitizePlayer(v.sender);
        if (!sender || (v.mode !== 'coop' && v.mode !== 'duel')) return null;
        return { type: 'hello', sender, mode: v.mode };
      }
      case 'state': {
        if (!exact(v, ['type', 'sender', 'players', 'project', 'mode', 'round', 'revision'])) return null;
        if (!safeId(v.sender) || !Array.isArray(v.players) || v.players.length > 4 || (v.mode !== 'coop' && v.mode !== 'duel')) return null;
        if (!Number.isInteger(v.round) || !Number.isInteger(v.revision)) return null;
        const players = v.players.map(sanitizePlayer);
        if (players.some(p => !p)) return null;
        if (!obj(v.project)) return null;
        const allowed = ['version', 'name', 'genre', 'bpm', 'swing', 'harmony', 'bars', 'sections', 'arrangement', 'mixer', 'bonus'];
        if (!exact(v.project, allowed)) return null;
        const project = sanitizeProject(v.project);
        project.name = 'Friend Jam';
        return { type: 'state', sender: v.sender, players: players as JamPlayer[], project, mode: v.mode, round: v.round, revision: v.revision };
      }
      case 'toggle':
        if (!exact(v, ['type', 'sender', 'section', 'track', 'step', 'on'])) return null;
        if (!safeId(v.sender) || !SECTIONS.includes(v.section) || !TRACKS.includes(v.track) ||
          !Number.isInteger(v.step) || v.step < 0 || v.step > 15 || typeof v.on !== 'boolean') return null;
        return { type: 'toggle', sender: v.sender, section: v.section, track: v.track, step: v.step, on: v.on };
      case 'emote':
        if (!exact(v, ['type', 'sender', 'emote']) || !safeId(v.sender) || !EMOTES.includes(v.emote)) return null;
        return { type: 'emote', sender: v.sender, emote: v.emote };
      case 'score':
        if (!exact(v, ['type', 'sender', 'score', 'finished', 'round']) || !safeId(v.sender) ||
          !Number.isFinite(v.score) || v.score < 0 || v.score > 1000000 || typeof v.finished !== 'boolean' || !Number.isInteger(v.round)) return null;
        return { type: 'score', sender: v.sender, score: v.score, finished: v.finished, round: v.round };
      case 'leave':
        if (!exact(v, ['type', 'sender']) || !safeId(v.sender)) return null;
        return { type: 'leave', sender: v.sender };
      default: return null;
    }
  } catch { return null; }
}

function uid(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) return crypto.randomUUID();
  return 'p-' + Math.random().toString(36).slice(2) + Date.now().toString(36);
}

export interface JamEvents {
  change?: () => void;
  emote?: (player: string, emote: Emote) => void;
  notice?: (message: string) => void;
}

export class FriendJam {
  code = '';
  mode: JamMode = 'coop';
  players: JamPlayer[] = [];
  project: Project = createProject();
  me = '';
  host = '';
  local = false;
  round = 0;
  revision = 0;
  active = false;
  private transport: JamTransport | null = null;
  private unsubscribe: (() => void) | null = null;
  private factory: JamTransportFactory;
  private events: JamEvents;

  constructor(events: JamEvents = {}, factory: JamTransportFactory = broadcastTransport) {
    this.events = events; this.factory = factory;
  }
  get capacity(): number { return this.mode === 'duel' ? 2 : 4; }
  get isHost(): boolean { return this.host === this.me; }

  private makePlayer(look: Look, bot = false): JamPlayer {
    let name = assignProducerName();
    for (let i = 0; i < 20 && this.players.some(p => p.name === name); i++) name = assignProducerName();
    return { id: uid(), name, look: sanitizeLook(look)!, score: 0, finished: false, bot };
  }
  private shared(project: Project): Project {
    const p = sanitizeProject(clone(project));
    p.name = 'Friend Jam';
    return p;
  }

  create(mode: JamMode, project: Project, look: Look, local = false, code = generateRoomCode()): string {
    this.leave();
    code = normalizeRoomCode(code);
    if (!isValidRoomCode(code)) throw new Error('Room codes have exactly 4 letters.');
    this.code = code; this.mode = mode; this.local = local;
    this.project = this.shared(project);
    this.players = [];
    const p = this.makePlayer(look);
    this.players.push(p);
    this.me = p.id; this.host = p.id;
    this.round = 0; this.revision = 0; this.active = true;
    if (!local) this.connect();
    this.events.change?.();
    return code;
  }

  join(code: string, mode: JamMode, project: Project, look: Look): void {
    code = normalizeRoomCode(code);
    if (!isValidRoomCode(code)) throw new Error('Room codes have exactly 4 letters.');
    this.leave();
    this.code = code; this.mode = mode; this.local = false;
    this.project = this.shared(project);
    this.players = [];
    const p = this.makePlayer(look);
    this.players = [p]; this.me = p.id; this.host = '';
    this.active = true; this.round = 0; this.revision = 0;
    this.connect();
    this.send({ type: 'hello', sender: clone(p), mode });
    this.events.change?.();
  }

  private connect(): void {
    this.transport = this.factory(this.code);
    this.unsubscribe = this.transport.subscribe(m => this.receive(m));
  }
  private send(m: JamMessage): void {
    const valid = validateMessage(m);
    if (valid) this.transport?.send(valid);
  }
  private broadcast(): void {
    this.revision++;
    if (!this.local) this.send({ type: 'state', sender: this.me, players: clone(this.players), project: this.shared(this.project), mode: this.mode, round: this.round, revision: this.revision });
    this.events.change?.();
  }

  receive(raw: unknown): boolean {
    if (!this.active) return false;
    const m = validateMessage(raw);
    if (!m) return false;
    switch (m.type) {
      case 'hello': {
        if (!this.isHost) return false;
        if (m.mode !== this.mode) { this.events.notice?.('A friend tried to join with a different game mode.'); return false; }
        if (!this.players.some(p => p.id === m.sender.id)) {
          // A real friend replaces a bot in a duel.
          const bot = this.players.findIndex(p => p.bot);
          if (bot >= 0) this.players.splice(bot, 1);
          if (this.players.length >= this.capacity) return false;
          const p = m.sender;
          if (this.players.some(x => x.name === p.name)) p.name = assignProducerName();
          this.players.push(p);
        }
        this.broadcast();
        return true;
      }
      case 'state': {
        if (this.isHost) return false;
        if (this.host && this.host !== m.sender) return false;
        if (!m.players.some(p => p.id === this.me)) return false;
        this.host = m.sender;
        this.players = m.players;
        this.project = m.project;
        this.mode = m.mode;
        this.round = m.round;
        this.revision = m.revision;
        this.events.change?.();
        return true;
      }
      case 'toggle':
        if (!this.isHost || !this.players.some(p => p.id === m.sender)) return false;
        this.applyToggle(m.section, m.track, m.step, m.on);
        return true;
      case 'emote':
        if (!this.players.some(p => p.id === m.sender)) return false;
        this.events.emote?.(m.sender, m.emote);
        return true;
      case 'score': {
        if (!this.isHost || m.round !== this.round) return false;
        const p = this.players.find(x => x.id === m.sender);
        if (!p) return false;
        p.score = m.score; p.finished = m.finished;
        this.broadcast();
        return true;
      }
      case 'leave': {
        if (m.sender === this.host && !this.isHost) {
          this.leave();
          this.events.notice?.('The host closed the room. You can start a new jam anytime!');
          return true;
        }
        if (!this.isHost) return false;
        this.players = this.players.filter(p => p.id !== m.sender);
        this.broadcast();
        return true;
      }
    }
  }

  toggle(section: Section, track: Track, step: number, notes?: number[]): boolean {
    if (!this.active || this.mode !== 'coop' || !TRACKS.includes(track) || !SECTIONS.includes(section) || !Number.isInteger(step) || step < 0 || step > 15) return false;
    const on = !this.project.sections[section][track][step];
    if (this.isHost) this.applyToggle(section, track, step, on, notes);
    else this.send({ type: 'toggle', sender: this.me, section, track, step, on });
    return true;
  }
  private applyToggle(section: Section, track: Track, step: number, on: boolean, notes?: number[]): void {
    const value = notes && isAllowed(track, step, notes, this.project.harmony) ? [...notes] : defaultFor(this.project, track, step);
    this.project.sections[section][track][step] = on ? value : null;
    this.broadcast();
  }

  emote(emote: string, sender = this.me): boolean {
    if (!this.active || !(EMOTES as readonly string[]).includes(emote) || !this.players.some(p => p.id === sender)) return false;
    const e = emote as Emote;
    this.send({ type: 'emote', sender, emote: e });
    this.events.emote?.(sender, e);
    return true;
  }

  addLocalPlayer(look: Look): boolean {
    if (!this.active || !this.local || this.players.length >= this.capacity) return false;
    this.players.push(this.makePlayer(look));
    this.events.change?.();
    return true;
  }
  selectLocalPlayer(id: string): boolean {
    if (!this.local || !this.players.some(p => p.id === id && !p.bot)) return false;
    this.me = id; this.host = id;
    this.events.change?.();
    return true;
  }
  addBot(look: Look): boolean {
    if (!this.active || this.mode !== 'duel' || !this.isHost || this.players.length >= 2) return false;
    this.players.push(this.makePlayer(look, true));
    this.broadcast();
    return true;
  }
  newRound(): void {
    if (!this.active || !this.isHost) return;
    this.round++;
    for (const p of this.players) { p.score = 0; p.finished = false; }
    this.broadcast();
  }
  setScore(score: number, finished: boolean, player = this.me): void {
    if (!this.active) return;
    const safe = Math.max(0, Math.min(1000000, Math.round(score)));
    if (this.isHost) {
      const p = this.players.find(x => x.id === player);
      if (p) { p.score = safe; p.finished = finished; this.broadcast(); }
    } else if (player === this.me) {
      this.send({ type: 'score', sender: this.me, score: safe, finished, round: this.round });
    }
  }
  updateLook(look: Look): void {
    const p = this.players.find(x => x.id === this.me);
    const clean = sanitizeLook(look);
    if (p && clean && this.isHost) { p.look = clean; this.broadcast(); }
  }

  leave(): void {
    if (this.active && !this.local) this.send({ type: 'leave', sender: this.me });
    this.unsubscribe?.();
    this.transport?.close();
    this.unsubscribe = null; this.transport = null;
    this.active = false; this.players = []; this.code = ''; this.host = ''; this.me = '';
    this.events.change?.();
  }
}

import { defaultNotes } from './sequencer.ts';
function defaultFor(p: Project, t: Track, step: number): number[] { return defaultNotes(t, step, p.harmony); }

export function botScore(noteCount: number, random: () => number = Math.random): number {
  return Math.round(noteCount * (45 + random() * 25));
}

export type FriendCharacter = CharacterId;
export type FriendLoadout = Loadout;
