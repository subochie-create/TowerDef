/**
 * Versioned LocalStorage save with dependency-injected storage (testable).
 */
import type { DifficultyId } from './Difficulty';
import type { DailyResult } from './Daily';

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
  dailyBest: Record<string, DailyResult>;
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
 * Migration pipeline. Each step returns a new object (never mutating the
 * caller's); steps are idempotent. Add new steps as the schema grows.
 */
export function migrate(data: SaveData): SaveData {
  let out = { ...data };
  if (out.version < 1) {
    // v0 → v1: initial schema. Nothing persisted before v1 yet.
    out = { ...defaultSave(), ...out };
  }
  if (out.version < 2) {
    // v1 → v2: settings block (audio volumes).
    out = { ...out, settings: out.settings ?? { sfx: 0.7 } };
  }
  if (out.version < 4) {
    // v2 → v4: settings gained music/quality/feel fields.
    out = { ...out, settings: normalizeSettings(out.settings ?? {}) };
  }
  // NOTE: the step above already emits v5's feel fields for pre-v4 saves;
  // this step covers saves written at v4 without them.
  if (out.version < 5) {
    out = { ...out, settings: normalizeSettings(out.settings ?? {}) };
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

/** Fill any missing/wrong-typed settings field from the defaults. */
function normalizeSettings(prev: Partial<SaveSettings>): SaveSettings {
  const d = defaultSave().settings;
  return {
    sfx: typeof prev.sfx === 'number' ? prev.sfx : d.sfx,
    music: typeof prev.music === 'number' ? prev.music : d.music,
    quality:
      prev.quality === 'low' || prev.quality === 'medium' || prev.quality === 'high'
        ? prev.quality
        : d.quality,
    shake: typeof prev.shake === 'boolean' ? prev.shake : d.shake,
    flash: typeof prev.flash === 'boolean' ? prev.flash : d.flash,
    floaters: typeof prev.floaters === 'boolean' ? prev.floaters : d.floaters,
    colorblind: typeof prev.colorblind === 'boolean' ? prev.colorblind : d.colorblind,
  };
}

const DIFFICULTY_IDS: DifficultyId[] = ['artificer', 'engineer', 'master', 'ironman'];

function sanitizeDailyBest(v: unknown): Record<string, DailyResult> {
  if (typeof v !== 'object' || v === null || Array.isArray(v)) return {};
  const out: Record<string, DailyResult> = {};
  for (const [k, val] of Object.entries(v)) {
    if (typeof val !== 'object' || val === null) continue;
    const r = val as Record<string, unknown>;
    if (typeof r.won !== 'boolean') continue;
    out[k] = {
      won: r.won,
      leaks: typeof r.leaks === 'number' ? r.leaks : 0,
      stars: typeof r.stars === 'number' ? r.stars : 0,
      wavesCleared: typeof r.wavesCleared === 'number' ? r.wavesCleared : 0,
      score: typeof r.score === 'number' ? r.score : 0,
    };
  }
  return out;
}

/**
 * Type-validate a parsed save against the current schema. The default-spread
 * in load() only repairs MISSING fields; a save already at SAVE_VERSION with
 * wrong-typed fields (e.g. `settings: null`) would sail through migrate and
 * crash readers. Every field falls back to its default when its type is wrong.
 */
export function sanitize(parsed: unknown): SaveData {
  const d = defaultSave();
  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) return d;
  const p = parsed as Record<string, unknown>;
  const num = (v: unknown, fb: number): number =>
    typeof v === 'number' && Number.isFinite(v) ? v : fb;
  const bool = (v: unknown, fb: boolean): boolean => (typeof v === 'boolean' ? v : fb);
  const strArr = (v: unknown): string[] =>
    Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [];
  const numRec = (v: unknown): Record<string, number> => {
    if (typeof v !== 'object' || v === null || Array.isArray(v)) return {};
    const out: Record<string, number> = {};
    for (const [k, val] of Object.entries(v)) {
      if (typeof val === 'number' && Number.isFinite(val)) out[k] = val;
    }
    return out;
  };
  const settings =
    typeof p.settings === 'object' && p.settings !== null && !Array.isArray(p.settings)
      ? (p.settings as Partial<SaveSettings>)
      : {};
  return {
    version: num(p.version, d.version),
    bp: num(p.bp, d.bp),
    stars: numRec(p.stars),
    tree: strArr(p.tree),
    unlockedSpells: strArr(p.unlockedSpells),
    codex: strArr(p.codex),
    seenStories: strArr(p.seenStories),
    ironmanUnlocked: bool(p.ironmanUnlocked, d.ironmanUnlocked),
    tutorials: strArr(p.tutorials),
    endlessBest: numRec(p.endlessBest),
    achievements: strArr(p.achievements),
    dailyBest: sanitizeDailyBest(p.dailyBest),
    difficulty: DIFFICULTY_IDS.includes(p.difficulty as DifficultyId)
      ? (p.difficulty as DifficultyId)
      : d.difficulty,
    completedMaps: strArr(p.completedMaps),
    settings: normalizeSettings(settings),
  };
}

export class SaveManager {
  private storage: StorageLike;
  /** in-memory storage adopted after a throwing setItem (quota/private mode) */
  private promoted: StorageLike | null = null;

  constructor(storage: StorageLike) {
    this.storage = storage;
  }

  load(): SaveData {
    const raw = this.storage.getItem(SAVE_KEY);
    if (!raw) return defaultSave();
    try {
      return migrate(sanitize(JSON.parse(raw)));
    } catch {
      // Corrupt save: start fresh rather than crash the game.
      return defaultSave();
    }
  }

  save(data: SaveData): void {
    const payload = JSON.stringify({ ...data, version: SAVE_VERSION });
    try {
      this.storage.setItem(SAVE_KEY, payload);
    } catch {
      // quota exhaustion / private-mode webviews: keep playing in memory
      // instead of throwing inside whatever bus handler called update()
      if (!this.promoted) {
        this.promoted = memoryStorage();
        this.storage = this.promoted;
      }
      this.storage.setItem(SAVE_KEY, payload);
    }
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
