/**
 * Art mapping (see docs/CREDITS.md).
 *
 * Hybrid steampunk direction: generated Brasshold art packs (ChatGPT image
 * generation, Dec 2026) as the primary layer — towers, enemies, biome tiles
 * and portraits — unified by the soot-grading + darkness passes. Kenney CC0
 * ground tiles remain as a fallback when a biome tile is missing.
 */
import { ENEMIES } from '../data';

/** Tiling ground variants (public/assets/art/ground_*.png) — fallback only. */
export const GROUND_KEYS = [
  'ground_0',
  'ground_1',
  'ground_2',
  'ground_3',
  'ground_4',
  'ground_5',
  'ground_6',
  'ground_7',
  'ground_8',
  'ground_9',
  'ground_10',
  'ground_11',
];

/** Per-map biome ground tile (public/assets/art/tile_*.png). */
export const MAP_TILES: Record<string, string> = {
  whistleworks: 'tile_whistleworks',
  foundry: 'tile_foundry',
  aqueduct: 'tile_aqueduct',
  skybridge: 'tile_skybridge',
  foundrykings: 'tile_foundry',
  bastion: 'tile_bastion',
  // Act V reuses the existing biome pool (no new tiles generated yet)
  riverside: 'tile_aqueduct',
  spire: 'tile_skybridge',
};

/** Dialogue portrait per speaker (public/assets/art/portrait_*.png). */
export const PORTRAIT_KEYS: Record<string, string> = {
  'Wren Halloway': 'portrait_wren',
  'Gideon Marlowe': 'portrait_gideon',
  Kestrel: 'portrait_kestrel',
  'Baron Aldric Thorne': 'portrait_baron',
  Cogsworth: 'portrait_cogsworth',
};

export interface EnemyArt {
  /** texture key in public/assets/art/ */
  key: string;
  /** approximate sprite body color, used to blend status tints */
  base: number;
  /** scale multiplier on top of the radius-derived scale */
  scale: number;
}

/** All enemies use the generated clockwork-army sprites; status blending
 *  tints toward the faction color from enemies.json. */
export const ENEMY_ART: Record<string, EnemyArt> = Object.fromEntries(
  ENEMIES.map((e) => [e.id, { key: `unit-${e.id}`, base: e.color, scale: 1 }]),
);

/** Full-screen soot grading over the world layer (steampunk gloom). */
export const GRADING_COLOR = 0x2a1e12;
export const GRADING_ALPHA = 0.3;