/**
 * Art mapping for the Kenney CC0 packs (see docs/CREDITS.md).
 *
 * Hybrid steampunk direction: Kenney tiles/robots as the base layer, unified
 * by a soot-grading overlay + brass railway paths + procedural motifs.
 * Enemies without an entry here (flyers) keep procedural sprites.
 */

/** Tiling ground variants (public/assets/art/ground_*.png). */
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

export interface EnemyArt {
  /** texture key in public/assets/art/ */
  key: string;
  /** approximate sprite body color, used to blend status tints */
  base: number;
  /** scale multiplier on top of the radius-derived scale */
  scale: number;
}

/** Ground units → Kenney robot-pack top-view sprites (clockwork army). */
export const ENEMY_ART: Record<string, EnemyArt> = {
  sapper: { key: 'robot_blue', base: 0x7fa8d9, scale: 1 },
  hound: { key: 'robot_yellow', base: 0xf0c040, scale: 0.9 },
  ironclad: { key: 'robot_red', base: 0xe2704f, scale: 1.1 },
  gearling: { key: 'robot_green', base: 0x7fd0b0, scale: 0.55 },
  foreman: { key: 'robot_red', base: 0xe2704f, scale: 1.5 },
  warden: { key: 'robot_blue', base: 0x7fa8d9, scale: 1.4 },
  brute: { key: 'robot_red', base: 0xe2704f, scale: 1.6 },
  colossus: { key: 'robot_red', base: 0xe2704f, scale: 1.9 },
  cogsworth: { key: 'robot_yellow', base: 0xf0c040, scale: 1.4 },
};

/** Full-screen soot grading over the world layer (steampunk gloom). */
export const GRADING_COLOR = 0x2a1e12;
export const GRADING_ALPHA = 0.3;
