import { MAPS } from '../data';
import type { DifficultyId } from './Difficulty';

/**
 * Daily challenge: a deterministic, date-seeded run that is identical for
 * every player on a given day — a fixed map, difficulty, and a small stack
 * of handicapping modifiers. Scored locally (no backend); best result per
 * day is persisted in the save.
 */

/** Enemy/economy-side adjustments layered on top of the base difficulty. */
export interface ChallengeMods {
  /** enemy hp multiplier */
  hp?: number;
  /** enemy speed multiplier */
  speed?: number;
  /** gold income multiplier */
  gold?: number;
  /** flat integrity delta (can be negative) */
  integrity?: number;
}

export interface ChallengeModifier {
  id: string;
  name: string;
  desc: string;
  mods: ChallengeMods;
}

/** Hand-tuned pool; the daily picks 1-2 of these per day. */
export const MODIFIERS: ChallengeModifier[] = [
  { id: 'swift', name: 'Swift Cogs', desc: '+20% enemy speed', mods: { speed: 1.2 } },
  { id: 'heavy', name: 'Heavy Plating', desc: '+25% enemy HP', mods: { hp: 1.25 } },
  { id: 'poor', name: 'Tight Budgets', desc: '−20% gold income', mods: { gold: 0.8 } },
  { id: 'fragile', name: 'Fragile Lines', desc: '−4 city integrity', mods: { integrity: -4 } },
  { id: 'brutal', name: 'Brutal Push', desc: '+15% HP, +10% speed', mods: { hp: 1.15, speed: 1.1 } },
  { id: 'siege', name: 'Long Siege', desc: '+20% HP, −10% gold', mods: { hp: 1.2, gold: 0.9 } },
];

export interface DailyChallenge {
  /** YYYY-MM-DD (UTC — the rotation boundary for every player) */
  key: string;
  mapId: string;
  difficulty: DifficultyId;
  modifiers: ChallengeModifier[];
  /** combined effect of the picked modifiers */
  mods: ChallengeMods;
}

/** FNV-1a string hash → uint32. Deterministic across runs/platforms. */
function hashStr(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** UTC calendar day as YYYY-MM-DD — the daily must rotate at the same
 *  instant for every player, so local dates would break parity across
 *  timezones. */
export function todayKey(d: Date = new Date()): string {
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/** Build today's (or a given day's) challenge deterministically. */
export function getDaily(key: string = todayKey()): DailyChallenge {
  const seed = hashStr(`brasshold-daily-${key}`);
  const map = MAPS[seed % MAPS.length];
  const diffs: DifficultyId[] = ['engineer', 'master'];
  const difficulty = diffs[(seed >>> 8) % diffs.length];

  const count = 1 + ((seed >>> 16) % 2); // 1 or 2 modifiers
  const modifiers: ChallengeModifier[] = [];
  const mods: ChallengeMods = {};
  const used = new Set<number>();
  for (let i = 0; i < count; i++) {
    let idx = hashStr(`${key}-mod-${i}`) % MODIFIERS.length;
    let guard = 0;
    while (used.has(idx) && guard++ < MODIFIERS.length) idx = (idx + 1) % MODIFIERS.length;
    used.add(idx);
    const m = MODIFIERS[idx];
    modifiers.push(m);
    mods.hp = (mods.hp ?? 1) * (m.mods.hp ?? 1);
    mods.speed = (mods.speed ?? 1) * (m.mods.speed ?? 1);
    mods.gold = (mods.gold ?? 1) * (m.mods.gold ?? 1);
    mods.integrity = (mods.integrity ?? 0) + (m.mods.integrity ?? 0);
  }

  return { key, mapId: map.id, difficulty, modifiers, mods };
}

/** A recorded daily result (stored per day-key). */
export interface DailyResult {
  won: boolean;
  leaks: number;
  stars: number;
  wavesCleared: number;
  score: number;
}

/** Higher is better: win > stars > waves > few leaks. */
export function dailyScore(r: Omit<DailyResult, 'score'>): number {
  return (r.won ? 1000 : 0) + r.stars * 100 + r.wavesCleared * 10 - r.leaks * 5;
}

export function isBetterDaily(next: DailyResult, prev?: DailyResult): boolean {
  if (!prev) return true;
  return next.score > prev.score;
}