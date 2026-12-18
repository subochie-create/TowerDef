/**
 * Versioned LocalStorage save with dependency-injected storage (testable).
 */
import type { DifficultyId } from './Difficulty';

export const SAVE_KEY = 'brasshold-siege-save';
export const SAVE_VERSION = 8;

export interface SaveSettings {
  /** sfx volume, 0..1 */
  sfx: number;
  /** music volume, 0..1 */
  music: number;
  /** particle density */
  quality: 'low' | 'medium' | 'high';
  /** camera shake on explosions */
  shake: boolean;
  /** lightning/explosion screen flashes */
  flash: boolean;
  /** floating combat text */
  floaters: boolean;
  /** shape markers for status effects (accessibility) */
  colorblind: boolean;
}

export interface SaveData {
  version: number;
  /** Blueprint Points (meta currency) */
  bp: number;
  /** best stars per map id */
  stars: Record<string, number>;
  /** purchased skill node ids */
  tree: string[];
  /** spells unlocked outside the story (tree purchases) */
  unlockedSpells: string[];
  /** codex entry ids discovered */
  codex: string[];
  /** story beats already shown (interludes skippable after) */
  seenStories: string[];
  /** campaign completed on master → ironman available */
  ironmanUnlocked: boolean;
  /** tutorial/coach-mark ids already shown */
  tutorials: string[];
  /** deepest endless wave reached per map id */
  endlessBest: Record<string, number>;
  /** unlocked achievement ids */
  achievements: string[];
  /** best daily-challenge result per day-key (YYYY-MM-DD) */
  dailyBest: Record<string, import('./Daily').DailyResult>;
  difficulty: DifficultyId;
  /** maps completed at least once, in order finished */
  completedMaps: string[];
  settings: SaveSettings;
}

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

/** In-memory storage fallback (tests, SSR, private mode). */
export function memoryStorage(): StorageLike {
  const map = new Map<string, string>();
  return {
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => void map.set(k, v),
    removeItem: (k) => void map.delete(k),
  };
}

export function defaultSave(): SaveData {
  return {
    version: SAVE_VERSION,
    bp: 0,
    stars: {},
    tree: [],
    unlockedSpells: [],
    codex: [],
    seenStories: [],
    ironmanUnlocked: false,
    tutorials: [],
    endlessBest: {},
    achievements: [],
    dailyBest: {},
    difficulty: 'engineer',
    completedMaps: [],
    settings: {
      sfx: 0.7,
      music: 0.5,
      quality: 'high',
      shake: true,
      flash: true,
      floaters: true,
      colorblind: false,
    },
  };
}

/**
 * Migration pipeline. Each step transforms an older shape in place and
 * bumps the version. Add new steps as the schema grows.
 */
export function migrate(data: SaveData): SaveData {
  let out = data;
  if (out.version < 1) {
    // v0 → v1: initial schema. Nothing persisted before v1 yet.
    out = { ...defaultSave(), ...out };
  }
  if (out.version < 2) {
    // v1 → v2: settings block (audio volumes).
    out = { ...out, settings: out.settings ?? { sfx: 0.7 } };
  }
  if (out.version < 3) {
    // v2 → v3: music volume (later steps add the remaining fields).
    const prev = out.settings ?? defaultSave().settings;
    out = {
      ...out,
      settings: {
        sfx: prev.sfx ?? 0.7,
        music: prev.music ?? 0.5,
        quality: prev.quality ?? 'high',
        shake: true,
        flash: true,
        floaters: true,
        colorblind: false,
      },
    };
  }
  if (out.version < 4) {
    // v3 → v4: particle quality setting.
    const prev = out.settings ?? defaultSave().settings;
    out = {
      ...out,
      settings: {
        sfx: prev.sfx ?? 0.7,
        music: prev.music ?? 0.5,
        quality: prev.quality ?? 'high',
        shake: true,
        flash: true,
        floaters: true,
        colorblind: false,
      },
    };
  }
  // NOTE: the v4 step above already emits v5's feel fields for pre-v4 saves;
  // this step covers saves that were written at v4 without them.
  if (out.version < 5) {
    const prev = out.settings ?? defaultSave().settings;
    out = {
      ...out,
      settings: { ...prev, shake: prev.shake ?? true, flash: prev.flash ?? true, floaters: prev.floaters ?? true, colorblind: prev.colorblind ?? false },
    };
  }
  if (out.version < 6) {
    // v5 → v6: coach-mark progress + endless personal bests.
    out = { ...out, tutorials: out.tutorials ?? [], endlessBest: out.endlessBest ?? {} };
  }
  if (out.version < 7) {
    // v6 → v7: achievement unlocks.
    out = { ...out, achievements: out.achievements ?? [] };
  }
  if (out.version < 8) {
    // v7 → v8: daily-challenge bests.
    out = { ...out, dailyBest: out.dailyBest ?? {} };
  }
  out.version = SAVE_VERSION;
  return out;
}

export class SaveManager {
  constructor(private storage: StorageLike) {}

  load(): SaveData {
    const raw = this.storage.getItem(SAVE_KEY);
    if (!raw) return defaultSave();
    try {
      const parsed = JSON.parse(raw) as SaveData;
      return migrate({ ...defaultSave(), ...parsed });
    } catch {
      // Corrupt save: start fresh rather than crash the game.
      return defaultSave();
    }
  }

  save(data: SaveData): void {
    this.storage.setItem(SAVE_KEY, JSON.stringify({ ...data, version: SAVE_VERSION }));
  }

  reset(): void {
    this.storage.removeItem(SAVE_KEY);
  }

  /** Mutate + persist in one step. Returns the new data. */
  update(fn: (data: SaveData) => void): SaveData {
    const data = this.load();
    fn(data);
    this.save(data);
    return data;
  }

  totalStars(data: SaveData): number {
    return Object.values(data.stars).reduce((sum, n) => sum + n, 0);
  }
}

function defaultStorage(): StorageLike {
  try {
    const ls = globalThis.localStorage;
    if (ls) return ls as StorageLike;
  } catch {
    // localStorage can throw in sandboxed iframes — fall through.
  }
  return memoryStorage();
}

/** App-wide singleton (tests construct their own SaveManager). */
export const saveManager = new SaveManager(defaultStorage());
