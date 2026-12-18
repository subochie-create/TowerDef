/**
 * Shared types for all game data and systems.
 * Everything content-related is described here; data lives in src/data/*.json.
 */
import type { DifficultyId } from './Difficulty';

// ---------------------------------------------------------------- geometry

export interface Point {
  x: number;
  y: number;
}

/** A grid cell in column/row space (open-field maps). */
export interface Cell {
  col: number;
  row: number;
}

/** Playfield rectangle (HUD occupies the top, tower panel the bottom). */
export const GAME_W = 1280;
export const GAME_H = 720;
export const PLAY_TOP = 64;
export const PLAY_BOTTOM = 640;

/** Standard grid for open-field maps: 20 x 9 tiles of 64px inside the playfield. */
export const GRID = {
  cols: 20,
  rows: 9,
  tile: 64,
  offsetX: 0,
  offsetY: PLAY_TOP,
} as const;

// ---------------------------------------------------------------- enemies

export interface EnemyDef {
  id: string;
  name: string;
  description: string;
  hp: number;
  /** pixels per second along its path */
  speed: number;
  /** flat damage reduction per hit */
  armor: number;
  /** gold reward on kill (before difficulty/wave multipliers) */
  gold: number;
  /** integrity lost if this enemy leaks */
  leakCost: number;
  flying: boolean;
  /** placeholder render color */
  color: number;
  radius: number;
  /** 0..1 fraction of poison damage ignored */
  poisonResist: number;
  /** 0..1 fraction of slow effectiveness ignored */
  slowResist: number;
  /** true = mini-boss/boss (bigger hp bar, louder leak) */
  boss?: boolean;
  /** reuse another enemy's sprite art (reskin bosses); defaults to own id */
  artId?: string;
}

// ---------------------------------------------------------------- towers

export interface TierStats {
  damage: number;
  range: number;
  /** shots per second */
  fireRate: number;
  /** cost to upgrade to the NEXT tier; null when maxed */
  upgradeCost: number | null;
  splashRadius?: number;
  chainJumps?: number;
  /** damage multiplier per additional chain jump (0.75 = -25% per jump) */
  chainFalloff?: number;
  /** speed multiplier applied to slowed enemies (0.55 = 45% slow) */
  slowFactor?: number;
  slowDuration?: number;
  poisonDps?: number;
  poisonDuration?: number;
  armorPierce?: number;
  /** support towers: buff other towers inside this radius (non-stacking, best wins) */
  support?: {
    auraRadius: number;
    fireRateBonus: number;
    rangeBonus: number;
  };
}

export interface TowerDef {
  id: string;
  name: string;
  description: string;
  hotkey: string;
  /** placeholder render color */
  color: number;
  buildCost: number;
  targetsAir: boolean;
  targetsGround: boolean;
  /** true = instant beam (no projectile travel) */
  instant: boolean;
  projectileSpeed: number;
  /** impact burst style for projectile towers */
  impact?: 'spark' | 'smoke' | 'frost' | 'acid' | 'tracer';
  /** visual loft height for arcing shells (px), 0 = straight */
  arc?: number;
  /** exactly 3 tiers */
  tiers: TierStats[];
}

// ---------------------------------------------------------------- spells

export type SpellTargeting = 'point' | 'none';

export interface SpellDef {
  id: string;
  name: string;
  description: string;
  hotkey: string;
  /** seconds */
  cooldown: number;
  targeting: SpellTargeting;
  color: number;
  /** aoe radius for point-targeted spells */
  radius?: number;
  damage?: number;
  knockback?: number;
  stunDuration?: number;
  fireRateMult?: number;
  duration?: number;
  repair?: number;
  /** 'story' = gifted by campaign events; 'tree' = purchased in skill tree */
  unlock: 'story' | 'tree';
  /** skill node id that unlocks this spell when purchased (tree spells) */
  unlockNode?: string;
}

// ---------------------------------------------------------------- maps & waves

export interface WaveGroup {
  enemy: string;
  count: number;
  /** seconds between spawns in this group */
  interval: number;
  /** seconds after wave start before this group begins */
  delay: number;
  /** which path (fixed maps) or entry cell index (open maps) to use */
  pathIndex?: number;
}

export interface WaveDef {
  groups: WaveGroup[];
  /** gold awarded on completion (before multipliers) */
  reward: number;
  /** per-wave enemy hp multiplier (endless mode; absent = 1) */
  hpMult?: number;
}

export interface MapAtmosphere {
  /** soot-grading tint over the world layer */
  gradingColor: number;
  gradingAlpha: number;
  /** ambient particle field */
  particles: 'soot' | 'embers' | 'wisps';
  /** flickering additive light pools */
  lightPools: number;
  /** darkness-mask strength (0 = none, 0.4 = heavy night ops) */
  darkness?: number;
  /** ambient weather effect */
  weather?: 'rain' | 'fog' | 'shimmer';
}

export interface MapDef {
  id: string;
  name: string;
  act: number;
  /** campaign order, 1-based */
  order: number;
  type: 'fixed' | 'open';
  description: string;
  /** fixed maps: one or more waypoint tracks (pixel coords) */
  paths: Point[][];
  pathWidth: number;
  /** open maps: blocked terrain cells + spawn/goal cells */
  grid?: {
    blocked: Cell[];
    /** spawn cells on the left edge */
    entries: Cell[];
    /** goal cells on the right edge */
    goals: Cell[];
  };
  waves: WaveDef[];
  /** key into story data for the pre-battle interlude */
  storyKey?: string;
  atmosphere?: MapAtmosphere;
}

// ---------------------------------------------------------------- progression

export interface PerkEffect {
  damageMult?: number;
  fireRateMult?: number;
  rangeMult?: number;
  /** instant gold */
  gold?: number;
  /** instant integrity (capped at max) */
  integrity?: number;
  /** multiplier on the next wave's reward */
  waveGoldMult?: number;
  spellCdMult?: number;
  /** passive gold per second for the rest of the map */
  goldPerSec?: number;
  /** integrity restored per wave completed, for the rest of the map */
  repairPerWave?: number;
}

export interface PerkDef {
  id: string;
  name: string;
  description: string;
  effect: PerkEffect;
}

export type SkillBranch = 'ordnance' | 'engineering' | 'artifice' | 'fortification';

/** All effects are additive modifiers aggregated from purchased nodes. */
export interface TreeModifiers {
  damage: number;
  range: number;
  splash: number;
  /** negative = cheaper towers */
  towerCost: number;
  /** added to the base 0.7 sell refund */
  sellRefund: number;
  startGold: number;
  waveGold: number;
  /** negative = faster spells */
  spellCooldown: number;
  artilleryRadius: number;
  ventRadius: number;
  /** seconds added to steam vent stun */
  ventStun: number;
  /** seconds added to overclock duration */
  overclockDuration: number;
  /** flat starting integrity */
  integrity: number;
  repairPerWave: number;
}

export interface SkillNodeDef {
  id: string;
  branch: SkillBranch;
  name: string;
  description: string;
  cost: number;
  requires?: string[];
  /** total campaign stars required to purchase */
  minStars?: number;
  effects: Partial<TreeModifiers>;
}

// ---------------------------------------------------------------- story & codex

export interface DialogueLine {
  speaker: string;
  text: string;
}

export interface StoryBeat {
  id: string;
  title: string;
  lines: DialogueLine[];
}

export interface CodexEntry {
  id: string;
  category: 'tower' | 'enemy' | 'spell' | 'character' | 'lore';
  title: string;
  text: string;
}

export interface AchievementDef {
  id: string;
  title: string;
  description: string;
}

// ---------------------------------------------------------------- events

export interface GameEventMap {
  'gold:changed': { gold: number; delta: number };
  'integrity:changed': { integrity: number; delta: number };
  'wave:started': { index: number; total: number };
  'wave:completed': { index: number; reward: number };
  'enemy:killed': { enemyId: string; gold: number };
  'enemy:leaked': { enemyId: string; cost: number };
  'tower:placed': { towerId: string };
  'tower:sold': { refund: number };
  'spell:cast': { spellId: string };
  'perk:offered': { options: PerkDef[] };
  'codex:unlock': { entryId: string };
  'game:over': { won: boolean; stars: number; leaks: number; difficulty: DifficultyId };
  'achievement:unlocked': { id: string };
}
