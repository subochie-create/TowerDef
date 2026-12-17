/**
 * Pure support-aura math (no Phaser) — unit-testable.
 *
 * Workshop towers emit an aura; covered towers get the BEST bonus from any
 * covering workshop (bonuses never stack).
 */

export interface AuraSource {
  x: number;
  y: number;
  radius: number;
  fireRateBonus: number;
  rangeBonus: number;
}

export interface AuraPoint {
  x: number;
  y: number;
}

export interface AuraBonus {
  fireRate: number;
  range: number;
}

export function bestAura(sources: AuraSource[], target: AuraPoint): AuraBonus {
  let fireRate = 0;
  let range = 0;
  for (const s of sources) {
    if (Math.hypot(s.x - target.x, s.y - target.y) > s.radius) continue;
    if (s.fireRateBonus > fireRate) fireRate = s.fireRateBonus;
    if (s.rangeBonus > range) range = s.rangeBonus;
  }
  return { fireRate, range };
}
