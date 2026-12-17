import { describe, expect, it } from 'vitest';
import {
  bpForResult,
  computeDamage,
  computeModifiers,
  computePoisonDamage,
  investedGold,
  sellRefundRate,
  sellValue,
  spellCooldown,
  starsForRun,
  towerCost,
  ZERO_MODIFIERS,
} from '../src/core/Balance';
import type { TreeModifiers } from '../src/core/types';

describe('computeDamage', () => {
  it('applies flat armor reduction', () => {
    expect(computeDamage(20, 4)).toBe(16);
  });
  it('armor pierce offsets armor', () => {
    expect(computeDamage(20, 6, 4)).toBe(18);
    expect(computeDamage(20, 3, 8)).toBe(20);
  });
  it('always chips at least 1 damage', () => {
    expect(computeDamage(5, 50)).toBe(1);
  });
});

describe('computePoisonDamage', () => {
  it('scales by duration and resist', () => {
    expect(computePoisonDamage(10, 3, 0)).toBe(30);
    expect(computePoisonDamage(10, 3, 0.5)).toBe(15);
  });
});

describe('stars & blueprint points', () => {
  it('stars: 3 = no leaks, 2 = <=5, 1 = more', () => {
    expect(starsForRun(0)).toBe(3);
    expect(starsForRun(5)).toBe(2);
    expect(starsForRun(6)).toBe(1);
  });
  it('first clears pay more than replays', () => {
    expect(bpForResult(true, 3)).toBe(30);
    expect(bpForResult(false, 3)).toBe(10);
    expect(bpForResult(false, 1)).toBe(0);
  });
});

describe('economy helpers', () => {
  it('sell value floors', () => {
    expect(sellValue(100, 0.7)).toBe(70);
    expect(sellValue(99, 0.7)).toBe(69);
  });
  it('invested gold accumulates build + upgrades', () => {
    expect(investedGold(70, [60, 120, null], 0)).toBe(70);
    expect(investedGold(70, [60, 120, null], 1)).toBe(130);
    expect(investedGold(70, [60, 120, null], 2)).toBe(250);
  });
  it('tower cost modifier never goes below 1', () => {
    const mods = { ...ZERO_MODIFIERS, towerCost: -2 };
    expect(towerCost(70, mods)).toBe(1);
  });
  it('sell refund caps at 100%', () => {
    const mods = { ...ZERO_MODIFIERS, sellRefund: 0.5 };
    expect(sellRefundRate(mods)).toBe(1);
  });
  it('spell cooldown has a floor', () => {
    const mods = { ...ZERO_MODIFIERS, spellCooldown: -5 };
    expect(spellCooldown(20, mods)).toBe(1);
  });
});

describe('computeModifiers', () => {
  it('sums additive node effects', () => {
    const nodes = [
      { effects: { damage: 0.05 } as Partial<TreeModifiers> },
      { effects: { damage: 0.1, startGold: 50 } as Partial<TreeModifiers> },
    ];
    const mods = computeModifiers(nodes);
    expect(mods.damage).toBeCloseTo(0.15);
    expect(mods.startGold).toBe(50);
    expect(mods.integrity).toBe(0);
  });
  it('zero modifiers for empty tree', () => {
    expect(computeModifiers([])).toEqual(ZERO_MODIFIERS);
  });
});
