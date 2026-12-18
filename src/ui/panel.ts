import Phaser from 'phaser';
import { GAME_W, GAME_H } from '../core/types';

/** Shared brass theme for panels, bars and icons (Tier 2 UI pass). */
export const BRASS = 0xd9a441;
export const BRASS_DARK = 0x8a6a3f;

export interface BrassFrameOpts {
  /** corner rivets (default true) */
  rivets?: boolean;
  /** rivet spacing along the bottom edge in px (0 = none) */
  rivetEvery?: number;
  alpha?: number;
}

/**
 * Brass panel frame: double border, optional corner rivets and a riveted
 * bottom edge. Returns the graphics so callers can track/destroy it.
 */
export function drawBrassFrame(
  scene: Phaser.Scene,
  cx: number,
  cy: number,
  w: number,
  h: number,
  depth: number,
  opts: BrassFrameOpts = {},
): Phaser.GameObjects.Graphics | Phaser.GameObjects.NineSlice {
  // texture-backed 9-slice when the kit sheet is present (ART_PROMPTS §9):
  // corners stay fixed, edges stretch — the procedural vector frame stays
  // as the fallback for every caller
  if (scene.textures.exists('ui_panel')) {
    // NB: Phaser's NineSlice signature is (x, y, texture, frame, width,
    // height, leftWidth, rightWidth, topHeight, bottomHeight) — size before
    // insets; swapping them degenerates the slice into a brass column.
    // Insets also have to fit the target: top+bottom insets above the
    // height (64px bars vs 34px corners) collapse the centre field and
    // bleed brass through gaps — scale insets down on small panels.
    const inset = Math.max(8, Math.min(34, Math.floor(w / 4), Math.floor(h / 4)));
    return scene.add
      .nineslice(cx, cy, 'ui_panel', undefined, w, h, inset, inset, inset, inset)
      .setDepth(depth)
      .setAlpha(opts.alpha ?? 1);
  }
  const g = scene.add.graphics().setDepth(depth);
  const a = opts.alpha ?? 1;
  const x = cx - w / 2;
  const y = cy - h / 2;
  g.lineStyle(2, BRASS, 0.55 * a).strokeRect(x + 1, y + 1, w - 2, h - 2);
  g.lineStyle(1, BRASS_DARK, 0.75 * a).strokeRect(x + 4, y + 4, w - 8, h - 8);
  if (opts.rivets !== false) {
    const inset = 10;
    for (const [rx, ry] of [
      [x + inset, y + inset],
      [x + w - inset, y + inset],
      [x + inset, y + h - inset],
      [x + w - inset, y + h - inset],
    ]) {
      g.fillStyle(BRASS, 0.9 * a).fillCircle(rx, ry, 2.5);
      g.fillStyle(0x11151d, 0.6 * a).fillCircle(rx + 0.7, ry + 0.7, 1);
    }
  }
  if (opts.rivetEvery) {
    for (let rx = x + 28; rx < x + w - 16; rx += opts.rivetEvery) {
      g.fillStyle(BRASS, 0.4 * a).fillCircle(rx, y + h - 5, 2);
    }
  }
  return g;
}

/** Small filled gear icon (skill-tree nodes, panel accents). */
export function drawGearIcon(
  g: Phaser.GameObjects.Graphics,
  x: number,
  y: number,
  r: number,
  color: number,
  alpha = 1,
): void {
  g.fillStyle(color, alpha);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
    g.fillCircle(x + Math.cos(a) * r, y + Math.sin(a) * r, r * 0.3);
  }
  g.fillCircle(x, y, r * 0.78);
  g.fillStyle(0x11151d, alpha).fillCircle(x, y, r * 0.32);
}

/**
 * Blueprint-style menu backdrop: deep-blue base, drafting grid and faint
 * gear outlines in the corners. Used by every full-screen menu scene.
 */
export function drawBlueprintBackground(scene: Phaser.Scene, depth = 0): Phaser.GameObjects.Graphics {
  const g = scene.add.graphics().setDepth(depth);
  g.fillStyle(0x101a2e, 1).fillRect(0, 0, GAME_W, GAME_H);
  g.lineStyle(1, 0x6fc3df, 0.05);
  for (let x = 0; x <= GAME_W; x += 40) g.lineBetween(x, 0, x, GAME_H);
  for (let y = 0; y <= GAME_H; y += 40) g.lineBetween(0, y, GAME_W, y);
  const gears: [number, number, number, number][] = [
    [140, 130, 90, 10],
    [GAME_W - 150, GAME_H - 120, 120, 12],
    [GAME_W - 90, 100, 55, 8],
    [110, GAME_H - 100, 70, 9],
  ];
  for (const [x, y, r, teeth] of gears) {
    g.lineStyle(2, 0x6fc3df, 0.07);
    g.strokeCircle(x, y, r);
    g.strokeCircle(x, y, r * 0.55);
    for (let i = 0; i < teeth; i++) {
      const a = (i / teeth) * Math.PI * 2;
      g.lineBetween(
        x + Math.cos(a) * r,
        y + Math.sin(a) * r,
        x + Math.cos(a) * (r + 9),
        y + Math.sin(a) * (r + 9),
      );
    }
  }
  return g;
}