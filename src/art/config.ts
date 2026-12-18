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

/**
 * Per-biome enemy-path styling (procedural, drawn by BattleScene.drawFixedMap).
 * A worn, embedded trail rather than a heavy black railway: a soft sunken
 * `edge`, the `body` trail, a lighter `wear` centre, and a faint metallic
 * `rail` accent — each tinted to sit naturally in its biome.
 */
export interface PathStyle {
  /** soft sunken border that blends the trail into the ground */
  edge: number;
  /** worn trail fill */
  body: number;
  /** subtle lighter centre (well-trodden wear) */
  wear: number;
  /** faint metallic rail accent */
  rail: number;
}

export const DEFAULT_PATH_STYLE: PathStyle = {
  edge: 0x241d14,
  body: 0x4a3d2e,
  wear: 0x5e4e3a,
  rail: 0xb08d57,
};

export const PATH_STYLES: Record<string, PathStyle> = {
  // soot & brass industrial
  whistleworks: { edge: 0x241d14, body: 0x4a3d2e, wear: 0x5e4e3a, rail: 0xb08d57 },
  // molten ash, ember-lit metal
  foundry: { edge: 0x261a14, body: 0x4c382c, wear: 0x60463a, rail: 0xc87a3a },
  // wet night slate & pale steel
  aqueduct: { edge: 0x18242c, body: 0x384a54, wear: 0x4a5e68, rail: 0x9ab4bc },
  // high-altitude sky stone, pale brass
  skybridge: { edge: 0x222a38, body: 0x465062, wear: 0x5a6478, rail: 0xc8b072 },
  // forge iron, ember brass
  foundrykings: { edge: 0x241a14, body: 0x483628, wear: 0x5c4636, rail: 0xb87838 },
  // fortress steel & gravel
  bastion: { edge: 0x181c24, body: 0x363c46, wear: 0x484e58, rail: 0x98a2b0 },
  // rain-slick dock stone & iron
  riverside: { edge: 0x1a2226, body: 0x384246, wear: 0x4a5458, rail: 0x8e988c },
  // polished clockwork brass & marble
  spire: { edge: 0x282218, body: 0x4c4432, wear: 0x605842, rail: 0xd4ac52 },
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
export const GRADING_ALPHA = 0.25;

/**
 * Readability pass (visual overhaul, phase 1). The shipped grading + darkness
 * stack crushed mid-tones into uniform murk; these scales lift the battlefield
 * ~20–30% while keeping the industrial gloom. Applied on top of the per-map
 * atmosphere values in BattleScene, so map data stays untouched.
 */
export const GRADING_SCALE = 0.72;
export const DARKNESS_SCALE = 0.75;
/** cool smog-blue ambient lift (screen blend) over the whole play field */
export const AMBIENT_LIFT_ALPHA = 0.14;
/** flat wash calming the biome tile wallpaper so paths/units carry contrast */
export const GROUND_CALM_ALPHA = 0.16;