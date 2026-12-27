import { readJSON, type KeyValueStore } from './storage.ts';
import { CHARACTER_IDS } from './characters.ts';
import type { CharacterId, ProgressStore } from './studioRoom.ts';

export const WORLD = { width: 1000, height: 720 };
export interface Point { x: number; y: number; }
export type BuildingId = 'studio' | 'stage' | 'shop' | 'plaza';
export interface Building {
  id: BuildingId; name: string; short: string; x: number; y: number; w: number; h: number;
  door: Point; color: string; roof: string; icon: string;
}
export const BUILDINGS: Building[] = [
  { id: 'studio', name: 'Home Studio', short: 'Studio', x: 65, y: 65, w: 220, h: 160, door: { x: 175, y: 250 }, color: '#ff8fab', roof: '#c94d91', icon: '🏠' },
  { id: 'stage', name: 'Level 29 Recording & Video Stage', short: 'Stage', x: 650, y: 60, w: 285, h: 170, door: { x: 792, y: 255 }, color: '#8d7bff', roof: '#5140b8', icon: '🎬' },
  { id: 'shop', name: 'Jester Drip Shop', short: 'Drip Shop', x: 65, y: 435, w: 220, h: 155, door: { x: 175, y: 410 }, color: '#ffc857', roof: '#ed8b36', icon: '🛍️' },
  { id: 'plaza', name: 'Block Party Plaza & Stadium', short: 'Plaza', x: 680, y: 440, w: 260, h: 175, door: { x: 810, y: 415 }, color: '#4fd1b5', roof: '#238e9d', icon: '🏟️' },
];

export type SampleId = 'bongo' | 'bell' | 'shaker' | 'zap' | 'wood' | 'whistle';
export interface Crate { id: string; name: string; location: string; x: number; y: number; sample: SampleId; sampleName: string; coins: number; color: string; }
export const CRATES: Crate[] = [
  { id: 'park', name: 'Park Crate', location: 'Park', x: 465, y: 105, sample: 'bongo', sampleName: 'Bouncy Bongo', coins: 15, color: '#ffad4d' },
  { id: 'alley', name: 'Record Shop Alley Crate', location: 'Record Shop Alley', x: 355, y: 640, sample: 'bell', sampleName: 'Sparkle Bell', coins: 15, color: '#55c8ff' },
  { id: 'skate', name: 'Skate Spot Crate', location: 'Skate Spot', x: 590, y: 625, sample: 'shaker', sampleName: 'Sunny Shaker', coins: 15, color: '#a6f06e' },
  { id: 'rooftop', name: 'Rooftop Corner Crate', location: 'Rooftop Corner', x: 955, y: 325, sample: 'zap', sampleName: 'Retro Zap', coins: 20, color: '#f58cf0' },
  { id: 'fountain', name: 'Fountain Crate', location: 'Plaza Fountain', x: 500, y: 455, sample: 'wood', sampleName: 'Wooden Pop', coins: 15, color: '#ffe066' },
  { id: 'garden', name: 'Garden Crate', location: 'Flower Garden', x: 35, y: 330, sample: 'whistle', sampleName: 'Happy Whistle', coins: 20, color: '#a99bff' },
];

export interface NPC { id: CharacterId; x: number; y: number; homeX: number; homeY: number; phase: number; }
const NPC_HOMES: Point[] = [{ x: 335, y: 270 }, { x: 635, y: 285 }, { x: 350, y: 455 }, { x: 650, y: 465 }];
export const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);

export function buildingAtDoor(p: Point): Building | null {
  return BUILDINGS.find(b => distance(p, b.door) <= 38) ?? null;
}
export function buildingAtPoint(p: Point): Building | null {
  return BUILDINGS.find(b => p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h) ?? null;
}
export function nearbyNPC(p: Point, npcs: NPC[], radius = 65): NPC | null {
  let best: NPC | null = null, bestD = radius;
  for (const n of npcs) {
    const d = distance(p, n);
    if (d <= bestD) { best = n; bestD = d; }
  }
  return best;
}
export function blocked(p: Point): boolean {
  if (p.x < 20 || p.y < 20 || p.x > WORLD.width - 20 || p.y > WORLD.height - 20) return true;
  if (BUILDINGS.some(b => p.x > b.x - 8 && p.x < b.x + b.w + 8 && p.y > b.y - 8 && p.y < b.y + b.h + 8)) return true;
  return distance(p, { x: 500, y: 360 }) < 65;
}

const KEY = 'lilproducer.town.v1';
export class TownStore {
  collected: string[] = [];
  private store: KeyValueStore;
  constructor(store: KeyValueStore) {
    this.store = store;
    const v = readJSON(store, KEY);
    if (Array.isArray(v)) this.collected = [...new Set(v.filter((id): id is string => typeof id === 'string' && CRATES.some(c => c.id === id)))];
  }
  samples(): SampleId[] { return CRATES.filter(c => this.collected.includes(c.id)).map(c => c.sample); }
  collect(id: string, progress: ProgressStore): Crate | null {
    const crate = CRATES.find(c => c.id === id);
    if (!crate || this.collected.includes(id)) return null;
    this.collected.push(id);
    this.store.setItem(KEY, JSON.stringify(this.collected));
    progress.award(0, crate.coins);
    return crate;
  }
  reset(): void { this.collected = []; this.store.removeItem(KEY); }
}

export interface TownEvent { type: 'door' | 'npc' | 'crate'; id: string; }
export class BeatTown {
  player: Point = { x: 420, y: 350 };
  target: Point | null = null;
  input: Point = { x: 0, y: 0 };
  npcs: NPC[] = [];
  moving = false;
  time = 0;
  private lastDoor: string | null = null;
  private lastNPC: string | null = null;
  private path: Point[] = [];
  store: TownStore;
  progress: ProgressStore;

  constructor(store: TownStore, progress: ProgressStore) {
    this.store = store; this.progress = progress;
    this.refreshNPCs();
  }
  refreshNPCs(): void {
    const selected = this.progress.data.selectedCharacter;
    this.npcs = CHARACTER_IDS.filter(id => id !== selected).map((id, i) => ({
      id, x: NPC_HOMES[i].x, y: NPC_HOMES[i].y, homeX: NPC_HOMES[i].x, homeY: NPC_HOMES[i].y, phase: i * 1.7,
    }));
    this.lastNPC = null;
  }

  /** Grid-based breadth-first path so tap-to-walk goes around buildings. */
  walkTo(p: Point): void {
    const size = 20;
    const cols = WORLD.width / size, rows = WORLD.height / size;
    const clampP = { x: Math.max(20, Math.min(WORLD.width - 20, p.x)), y: Math.max(20, Math.min(WORLD.height - 20, p.y)) };
    const cell = (q: Point) => ({
      x: Math.max(0, Math.min(cols - 1, Math.floor(q.x / size))),
      y: Math.max(0, Math.min(rows - 1, Math.floor(q.y / size))),
    });
    const center = (x: number, y: number) => ({ x: x * size + size / 2, y: y * size + size / 2 });
    const start = cell(this.player);
    let goal = cell(clampP);
    if (blocked(center(goal.x, goal.y))) {
      let best = Infinity;
      for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
        const c = center(x, y);
        if (!blocked(c)) {
          const d = distance(c, clampP);
          if (d < best) { best = d; goal = { x, y }; }
        }
      }
    }
    const key = (x: number, y: number) => y * cols + x;
    const prev = new Map<number, number>();
    const queue: Point[] = [start];
    prev.set(key(start.x, start.y), -1);
    let found = false;
    for (let qi = 0; qi < queue.length; qi++) {
      const q = queue[qi];
      if (q.x === goal.x && q.y === goal.y) { found = true; break; }
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const x = q.x + dx, y = q.y + dy, k = key(x, y);
        if (x < 0 || y < 0 || x >= cols || y >= rows || prev.has(k) || blocked(center(x, y))) continue;
        prev.set(k, key(q.x, q.y)); queue.push({ x, y });
      }
    }
    this.path = [];
    if (found) {
      let k = key(goal.x, goal.y);
      while (k !== -1 && k !== key(start.x, start.y)) {
        this.path.unshift(center(k % cols, Math.floor(k / cols)));
        k = prev.get(k)!;
      }
      if (!blocked(clampP)) this.path.push(clampP);
    }
    this.target = this.path.length ? this.path[this.path.length - 1] : null;
  }

  stopWalking(): void { this.path = []; this.target = null; }

  update(dt: number): TownEvent[] {
    dt = Math.min(Math.max(dt, 0), .05);
    this.time += dt;
    const speed = 230;
    this.moving = false;
    const len = Math.hypot(this.input.x, this.input.y);
    if (len > .05) {
      this.stopWalking();
      const mag = Math.max(1, len);
      const dx = this.input.x / mag * speed * dt, dy = this.input.y / mag * speed * dt;
      const nx = { x: this.player.x + dx, y: this.player.y };
      const ny = { x: this.player.x, y: this.player.y + dy };
      if (!blocked(nx)) this.player.x = nx.x;
      if (!blocked(ny)) this.player.y = ny.y;
      this.moving = true;
    } else if (this.path.length) {
      let remaining = speed * dt;
      while (remaining > 0 && this.path.length) {
        const next = this.path[0];
        const d = distance(this.player, next);
        if (d <= remaining) {
          this.player = { ...next }; this.path.shift(); remaining -= d;
        } else {
          this.player.x += (next.x - this.player.x) / d * remaining;
          this.player.y += (next.y - this.player.y) / d * remaining;
          remaining = 0;
        }
      }
      this.moving = true;
      if (!this.path.length) this.target = null;
    }
    for (const n of this.npcs) {
      n.x = n.homeX + Math.sin(this.time * .7 + n.phase) * 22;
      n.y = n.homeY + Math.cos(this.time * .5 + n.phase) * 10;
    }
    const events: TownEvent[] = [];
    const door = buildingAtDoor(this.player);
    if (door && this.lastDoor !== door.id) events.push({ type: 'door', id: door.id });
    this.lastDoor = door?.id ?? null;
    const npc = nearbyNPC(this.player, this.npcs);
    if (npc && this.lastNPC !== npc.id) events.push({ type: 'npc', id: npc.id });
    this.lastNPC = npc?.id ?? null;
    for (const c of CRATES) {
      if (!this.store.collected.includes(c.id) && distance(this.player, c) < 32) {
        if (this.store.collect(c.id, this.progress)) events.push({ type: 'crate', id: c.id });
      }
    }
    return events;
  }
}
