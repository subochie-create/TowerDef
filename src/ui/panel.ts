import Phaser from 'phaser';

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
): Phaser.GameObjects.Graphics {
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