import { readJSON, type KeyValueStore } from './storage.ts';
import type { Genre } from './sequencer.ts';
import { CHARACTERS } from './characters.ts';

export type CharacterId = 'lil' | 'jingles' | 'melody' | 'synth' | 'crunch';
export type ItemKind = 'sound' | 'character' | 'skin' | 'effect' | 'wearable';
export type WearSlot = 'hat' | 'headphones' | 'shades' | 'jacket' | 'accessory';
export type Loadout = Record<WearSlot, string>;
export interface ShopItem {
  id: string; name: string; kind: ItemKind; description: string;
  stars: number; coins: number; icon: string;
  genre?: Genre; character?: CharacterId;
  slot?: WearSlot; free?: boolean;
}
export const SHOP: ShopItem[] = [
  { id: 'pack-retro', name: 'Retro 8-Bit Arcade', kind: 'sound', description: 'Bouncy pixel-game chiptune sounds', stars: 1, coins: 40, icon: '🕹️', genre: 'retro' },
  { id: 'pack-afro', name: 'Afro-Bounce', kind: 'sound', description: 'Warm log drums and sunny keys', stars: 1, coins: 40, icon: '🌞', genre: 'afro' },
  { id: 'fx-confetti', name: 'Rainbow Confetti', kind: 'effect', description: 'Celebrate every hook with falling confetti', stars: 1, coins: 30, icon: '🎊' },
  { id: 'fx-stars', name: 'Shooting Stars', kind: 'effect', description: 'Add sparkling shooting stars to your music videos', stars: 1, coins: 35, icon: '🌠' },
  { id: 'fx-bubbles', name: 'Bubble Party', kind: 'effect', description: 'Fill your music videos with bouncy bubbles', stars: 1, coins: 25, icon: '🫧' },
  { id: 'skin-cyan', name: 'Neon Cyan', kind: 'skin', description: 'Electric cyan glow for your pads', stars: 0, coins: 20, icon: '💎' },
  { id: 'skin-gold', name: 'Gold Studio', kind: 'skin', description: 'Shiny gold studio pads', stars: 1, coins: 30, icon: '🥇' },
  { id: 'skin-rainbow', name: 'Rainbow Candy', kind: 'skin', description: 'Sweet rainbow candy pads', stars: 1, coins: 25, icon: '🍬' },
  { id: 'hat-classic', name: 'Signature Jester Cap', kind: 'wearable', slot: 'hat', free: true, description: 'Your own colorful bell-tipped cap', stars: 0, coins: 0, icon: '🔔' },
  { id: 'hat-gold', name: 'Level 29 Gold Bell-Cap', kind: 'wearable', slot: 'hat', description: 'A shining gold cap with golden bells', stars: 1, coins: 30, icon: '🎩' },
  { id: 'hat-neon', name: 'Neon Glow Cap', kind: 'wearable', slot: 'hat', description: 'A bright cap that glows on stage', stars: 1, coins: 25, icon: '✨' },
  { id: 'hat-platinum', name: 'Platinum Crown Jester', kind: 'wearable', slot: 'hat', description: 'A sparkling platinum crown for headliners', stars: 3, coins: 80, icon: '👑' },
  { id: 'phones-classic', name: 'Classic Studio', kind: 'wearable', slot: 'headphones', free: true, description: 'Comfortable classic studio headphones', stars: 0, coins: 0, icon: '🎧' },
  { id: 'phones-gold', name: 'Gold Pro Cans', kind: 'wearable', slot: 'headphones', description: 'Golden headphones for pro producers', stars: 1, coins: 35, icon: '🎧' },
  { id: 'phones-neon', name: 'Neon Cyber Headphones', kind: 'wearable', slot: 'headphones', description: 'Futuristic glowing headphones', stars: 1, coins: 30, icon: '🎧' },
  { id: 'shades-none', name: 'No Shades', kind: 'wearable', slot: 'shades', free: true, description: 'Show off your happy eyes', stars: 0, coins: 0, icon: '😊' },
  { id: 'shades-star', name: 'Star Shades', kind: 'wearable', slot: 'shades', description: 'Superstar star-shaped sunglasses', stars: 0, coins: 20, icon: '⭐' },
  { id: 'shades-gold', name: 'Gold Aviators', kind: 'wearable', slot: 'shades', description: 'Cool golden aviator sunglasses', stars: 1, coins: 30, icon: '🕶️' },
  { id: 'shades-visor', name: 'Retro Visor', kind: 'wearable', slot: 'shades', description: 'A bright retro arcade visor', stars: 1, coins: 25, icon: '🥽' },
  { id: 'jacket-classic', name: 'Signature Hoodie', kind: 'wearable', slot: 'jacket', free: true, description: 'Your cozy signature-color hoodie', stars: 0, coins: 0, icon: '👕' },
  { id: 'jacket-varsity', name: 'Level 29 Varsity Jacket', kind: 'wearable', slot: 'jacket', description: 'A sporty jacket with a 29 patch', stars: 1, coins: 40, icon: '🧥' },
  { id: 'jacket-gold', name: 'Gold Studio Hoodie', kind: 'wearable', slot: 'jacket', description: 'A warm golden hoodie', stars: 1, coins: 35, icon: '🧥' },
  { id: 'jacket-neon', name: 'Neon Track Jacket', kind: 'wearable', slot: 'jacket', description: 'A zip-up jacket with neon stripes', stars: 1, coins: 30, icon: '🧥' },
  { id: 'acc-none', name: 'No Accessory', kind: 'wearable', slot: 'accessory', free: true, description: 'Keep it simple', stars: 0, coins: 0, icon: '🎶' },
  { id: 'acc-pendant', name: 'Gold Mic Pendant', kind: 'wearable', slot: 'accessory', description: 'A tiny golden microphone pendant', stars: 1, coins: 25, icon: '🎙️' },
  { id: 'acc-diamond', name: 'Diamond Bell Chain', kind: 'wearable', slot: 'accessory', description: 'A sparkly chain with a diamond bell', stars: 2, coins: 50, icon: '💎' },
  { id: 'acc-mic', name: 'Retro Studio Mic', kind: 'wearable', slot: 'accessory', description: 'A vintage microphone to hold on stage', stars: 0, coins: 20, icon: '🎤' },
];

export const DEFAULT_LOADOUT: Loadout = { hat: 'hat-classic', headphones: 'phones-classic', shades: 'shades-none', jacket: 'jacket-classic', accessory: 'acc-none' };
export const WEAR_SLOTS: { id: WearSlot; name: string }[] = [
  { id: 'hat', name: 'Jester Hats' }, { id: 'headphones', name: 'Studio Headphones' },
  { id: 'shades', name: 'Shades' }, { id: 'jacket', name: 'Hoodies & Jackets' }, { id: 'accessory', name: 'Mics & Chains' },
];

export const SKIN_TONES = [
  { id: 'deep', name: 'Deep brown', color: '#5c3424', shade: '#452619' },
  { id: 'brown', name: 'Rich brown', color: '#8a5235', shade: '#6d3d27' },
  { id: 'tan', name: 'Warm tan', color: '#b8784e', shade: '#965d39' },
  { id: 'golden', name: 'Golden', color: '#d9a066', shade: '#b98049' },
  { id: 'olive', name: 'Light olive', color: '#e8bd91', shade: '#c99b70' },
  { id: 'light', name: 'Light peach', color: '#f6d7bd', shade: '#dbb496' },
] as const;
export const HAIRSTYLES = [
  { id: 'twists', name: 'Twists / Locs' },
  { id: 'puffs', name: 'Afro Puffs' },
  { id: 'fade', name: 'Fade' },
  { id: 'bob', name: 'Wavy Bob' },
  { id: 'bangs', name: 'Straight Bangs' },
  { id: 'spiky', name: 'Spiky Curls' },
] as const;
export type SkinTone = typeof SKIN_TONES[number]['id'];
export type Hairstyle = typeof HAIRSTYLES[number]['id'];
export interface Avatar { skin: SkinTone; hair: Hairstyle; }

export interface Progress {
  stars: number;
  coins: number;
  totalStars: number;
  completedChapters: number[];
  plaques: string[];
  lessons: string[];
  owned: string[];
  equippedCharacters: CharacterId[];
  selectedCharacter: CharacterId;
  avatars: Partial<Record<CharacterId, Avatar>>;
  effects: string[];
  loadout: Loadout;
  skin: string;
  avatar: Avatar;
  highScore: number;
  bestRhythm: number;
  rewardedGames: number;
}

export function defaultProgress(): Progress {
  return {
    stars: 0, coins: 0, totalStars: 0, completedChapters: [], plaques: [], lessons: [],
    owned: [], equippedCharacters: [], selectedCharacter: 'lil', avatars: {}, effects: [], loadout: { ...DEFAULT_LOADOUT }, skin: 'classic',
    avatar: { skin: 'brown', hair: 'twists' },
    highScore: 0, bestRhythm: 0, rewardedGames: 0,
  };
}

const KEY = 'lilproducer.progress.v1';
const num = (v: unknown) => typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.floor(v)) : 0;

export class ProgressStore {
  data: Progress;
  private store: KeyValueStore;
  constructor(store: KeyValueStore) {
    this.store = store;
    this.data = this.load();
  }
  private load(): Progress {
    const d = defaultProgress();
    const v = readJSON(this.store, KEY) as Partial<Progress> | null;
    if (!v || typeof v !== 'object') return d;
    d.stars = num(v.stars); d.coins = num(v.coins); d.totalStars = num(v.totalStars);
    d.highScore = num(v.highScore); d.bestRhythm = num(v.bestRhythm); d.rewardedGames = num(v.rewardedGames);
    d.completedChapters = Array.isArray(v.completedChapters) ? [...new Set(v.completedChapters.filter(n => Number.isInteger(n) && n >= 1 && n <= 5))] : [];
    d.plaques = Array.isArray(v.plaques) ? v.plaques.filter(x => typeof x === 'string') : [];
    d.lessons = Array.isArray(v.lessons) ? [...new Set(v.lessons.filter(x => typeof x === 'string'))] : [];
    d.owned = Array.isArray(v.owned) ? [...new Set(v.owned.filter(x => SHOP.some(i => i.id === x)))] : [];
    const ids: CharacterId[] = ['lil', 'jingles', 'melody', 'synth', 'crunch'];
    if (v.selectedCharacter && ids.includes(v.selectedCharacter)) d.selectedCharacter = v.selectedCharacter;
    d.equippedCharacters = Array.isArray(v.equippedCharacters)
      ? [...new Set(v.equippedCharacters.filter(c => ids.includes(c) && c !== d.selectedCharacter))] : [];
    d.effects = Array.isArray(v.effects) ? v.effects.filter(e => SHOP.some(i => i.id === e && i.kind === 'effect' && d.owned.includes(e))) : [];
    if (v.loadout && typeof v.loadout === 'object') {
      for (const slot of WEAR_SLOTS) {
        const id = v.loadout[slot.id];
        const item = SHOP.find(i => i.id === id && i.slot === slot.id);
        if (item && (item.free || d.owned.includes(item.id))) d.loadout[slot.id] = item.id;
      }
    }
    if (v.avatars && typeof v.avatars === 'object') {
      for (const id of ids) {
        const a = v.avatars[id];
        if (a && SKIN_TONES.some(t => t.id === a.skin) && HAIRSTYLES.some(h => h.id === a.hair)) d.avatars[id] = { skin: a.skin, hair: a.hair };
      }
    }
    if (typeof v.skin === 'string' && d.owned.includes(v.skin) && SHOP.some(i => i.id === v.skin && i.kind === 'skin')) d.skin = v.skin;
    if (v.avatar) {
      if (SKIN_TONES.some(s => s.id === v.avatar!.skin)) d.avatar.skin = v.avatar.skin;
      if (HAIRSTYLES.some(h => h.id === v.avatar!.hair)) d.avatar.hair = v.avatar.hair;
    }
    return d;
  }
  save(): void { this.store.setItem(KEY, JSON.stringify(this.data)); }
  award(stars: number, coins: number): void {
    this.data.stars += num(stars);
    this.data.totalStars += num(stars);
    this.data.coins += num(coins);
    this.save();
  }
  completeLesson(id: string): boolean {
    if (this.data.lessons.includes(id)) return false;
    this.data.lessons.push(id);
    this.award(1, 15);
    return true;
  }
  canAfford(id: string): boolean {
    const item = SHOP.find(i => i.id === id);
    return !!item && this.data.stars >= item.stars && this.data.coins >= item.coins;
  }
  buy(id: string): boolean {
    const item = SHOP.find(i => i.id === id);
    if (!item || item.free || this.data.owned.includes(id) || !this.canAfford(id)) return false;
    this.data.stars -= item.stars;
    this.data.coins -= item.coins;
    this.data.owned.push(id);
    this.equip(id, true);
    return true;
  }
  equip(id: string, force?: boolean): boolean {
    const item = SHOP.find(i => i.id === id);
    if (id === 'classic') { this.data.skin = 'classic'; this.save(); return true; }
    if (!item || (!item.free && !this.data.owned.includes(id))) return false;
    if (item.kind === 'wearable' && item.slot) this.data.loadout[item.slot] = id;
    if (item.kind === 'skin') this.data.skin = id;
    if (item.kind === 'effect') {
      if (this.data.effects.includes(id) && !force) this.data.effects = this.data.effects.filter(x => x !== id);
      else if (!this.data.effects.includes(id)) this.data.effects.push(id);
    }
    this.save();
    return true;
  }
  isEquipped(id: string): boolean {
    const item = SHOP.find(i => i.id === id);
    if (!item) return false;
    return item.slot ? this.data.loadout[item.slot] === id : item.kind === 'skin' ? this.data.skin === id : item.kind === 'effect' && this.data.effects.includes(id);
  }
  ownsGenre(g: Genre): boolean {
    const item = SHOP.find(i => i.genre === g);
    return !item || this.data.owned.includes(item.id);
  }
  selectCharacter(id: CharacterId): void {
    this.data.selectedCharacter = id;
    this.data.equippedCharacters = this.data.equippedCharacters.filter(c => c !== id);
    this.save();
  }
  toggleCompanion(id: CharacterId): void {
    if (id === this.data.selectedCharacter) return;
    const list = this.data.equippedCharacters;
    this.data.equippedCharacters = list.includes(id) ? list.filter(c => c !== id) : [...list, id];
    this.save();
  }
  avatarFor(id: CharacterId = this.data.selectedCharacter): Avatar {
    return this.data.avatars[id] ?? CHARACTERS[id].avatar;
  }
  setAvatar(a: Partial<Avatar>): void {
    const id = this.data.selectedCharacter;
    const next = { ...this.avatarFor(id) };
    if (a.skin && SKIN_TONES.some(s => s.id === a.skin)) next.skin = a.skin;
    if (a.hair && HAIRSTYLES.some(h => h.id === a.hair)) next.hair = a.hair;
    this.data.avatars[id] = next;
    this.data.avatar = next;
    this.save();
  }
  resetAvatar(): void {
    delete this.data.avatars[this.data.selectedCharacter];
    this.save();
  }
  recordRhythm(score: number, hits: number): { stars: number; coins: number; newBest: boolean } {
    const newBest = score > this.data.highScore;
    this.data.highScore = Math.max(this.data.highScore, num(score));
    this.data.bestRhythm = Math.max(this.data.bestRhythm, num(score));
    const stars = hits >= 8 ? 1 : 0;
    const coins = hits > 0 ? Math.min(30, Math.max(5, Math.floor(score / 150))) : 0;
    this.data.rewardedGames++;
    this.award(stars, coins);
    return { stars, coins, newBest };
  }
  reset(): void {
    const old = this.data;
    this.data = defaultProgress();
    this.data.avatar = old.avatar;
    this.data.avatars = old.avatars;
    this.data.selectedCharacter = old.selectedCharacter;
    this.data.equippedCharacters = old.equippedCharacters;
    this.save();
  }
}
