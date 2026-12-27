import { clone, sanitizeProject, type Project } from './sequencer.ts';
import { readJSON, type KeyValueStore } from './storage.ts';

export const MAX_SLOTS = 6;
const KEY = 'lilproducer.projects.v1';
const DRAFT = 'lilproducer.draft.v1';
export interface SavedProject { savedAt: number; project: Project; }

export class ProjectStore {
  private store: KeyValueStore;
  constructor(store: KeyValueStore) { this.store = store; }
  private check(slot: number) {
    if (!Number.isInteger(slot) || slot < 0 || slot >= MAX_SLOTS) throw new RangeError('Choose a save slot from 1 to 6');
  }
  list(): (SavedProject | null)[] {
    const raw = readJSON(this.store, KEY);
    return Array.from({ length: MAX_SLOTS }, (_, i) => {
      try {
        const item = Array.isArray(raw) ? raw[i] : null;
        if (!item) return null;
        return { savedAt: Number(item.savedAt) || 0, project: sanitizeProject(item.project) };
      } catch { return null; }
    });
  }
  save(slot: number, project: Project, name?: string): SavedProject {
    this.check(slot);
    const p = sanitizeProject(clone(project));
    if (name !== undefined) p.name = name.trim().slice(0, 40) || 'My Beat';
    const list = this.list();
    const item = { savedAt: Date.now(), project: p };
    list[slot] = item;
    this.store.setItem(KEY, JSON.stringify(list));
    return clone(item);
  }
  load(slot: number): Project | null {
    this.check(slot);
    const item = this.list()[slot];
    return item ? clone(item.project) : null;
  }
  delete(slot: number): void {
    this.check(slot);
    const list = this.list();
    list[slot] = null;
    this.store.setItem(KEY, JSON.stringify(list));
  }
  saveDraft(project: Project): void {
    try { this.store.setItem(DRAFT, JSON.stringify(project)); } catch { /* keep working in memory */ }
  }
  loadDraft(): Project | null {
    try {
      const v = readJSON(this.store, DRAFT);
      return v ? sanitizeProject(v) : null;
    } catch { return null; }
  }
  clearAll(): void { this.store.removeItem(KEY); this.store.removeItem(DRAFT); }
}
