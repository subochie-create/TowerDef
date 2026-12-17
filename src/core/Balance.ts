/**
 * Pure balance/economy functions. No Phaser imports — fully unit-testable.
 */
import type { TreeModifiers } from './types';

/** Flat armor reduction with minimum-1 chip damage. */
export function computeDamage(base: number, armor: number, pierce = 0): number {
  const effectiveArmor = Math.max(0, armor - pierce);
  return Math.max(1, Math.round(base - effectiveArmor));
}

/** Total poison damage over a duration, after resist. */
export function computePoisonDamage(dps: number, duration: number, resist = 0): number {
  return dps * duration * (1 - resist);
}

/** Star rating: 3 = no leaks, 2 = <=5 leaks, 1 = survived. */
export function starsForRun(leaks: number): number {
  if (leaks === 0) return 3;
  if (leaks <= 5) return 2;
  return 1;
}

/** Blueprint Points awarded for a result. */
export function bpForResult(firstClear: boolean, stars: number): number {
  const first = [0, 10, 20, 30];
  const replay = [0, 0, 5, 10];
  const table = firstClear ? first : replay;
  return table[stars] ?? 0;
}

/** Sell refund from total invested gold. */
export function sellValue(invested: number, refundRate: number): number {
  return Math.floor(invested * refundRate);
}

/** Wave completion reward after multipliers. */
export function waveReward(base: number, mult: number): number {
  return Math.round(base * mult);
}

/** Total invested gold for a tower at a given tier (build + upgrades). */
export function investedGold(buildCost: number, upgradeCosts: (number | null)[], tier: number): number {
  let total = buildCost;
  for (let i = 0; i < tier; i++) {
    total += upgradeCosts[i] ?? 0;
  }
  return total;
}

export const BASE_SELL_REFUND = 0.7;

export const ZERO_MODIFIERS: TreeModifiers = {
  damage: 0,
  range: 0,
  splash: 0,
  towerCost: 0,
  sellRefund: 0,
  startGold: 0,
  waveGold: 0,
  spellCooldown: 0,
  artilleryRadius: 0,
  ventRadius: 0,
  ventStun: 0,
  overclockDuration: 0,
  integrity: 0,
  repairPerWave: 0,
};

/** Aggregate additive modifiers from purchased skill nodes. */
export function computeModifiers(
  nodes: { effects: Partial<TreeModifiers> }[],
): TreeModifiers {
  const out: TreeModifiers = { ...ZERO_MODIFIERS };
  for (const node of nodes) {
    for (const key of Object.keys(out) as (keyof TreeModifiers)[]) {
      out[key] += node.effects[key] ?? 0;
    }
  }
  return out;
}

/** Effective tower cost after modifiers (never below 1). */
export function towerCost(base: number, mods: TreeModifiers): number {
  return Math.max(1, Math.round(base * (1 + mods.towerCost)));
}

/** Effective sell refund rate (capped at 1). */
export function sellRefundRate(mods: TreeModifiers): number {
  return Math.min(1, BASE_SELL_REFUND + mods.sellRefund);
}

/** Effective spell cooldown after modifiers (never below 1s). */
export function spellCooldown(base: number, mods: TreeModifiers): number {
  return Math.max(1, base * (1 + mods.spellCooldown));
}
