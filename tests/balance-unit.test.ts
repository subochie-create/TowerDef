import { describe, expect, it } from 'vitest';
import {
  BASE_SELL_REFUND,
  ZERO_MODIFIERS,
  bpForResult,
  computeModifiers,
  sellRefundRate,
  sellValue,
  spellCooldown,
  starsForRun,
  towerCost,
  waveReward,
} from '../src/core/Balance';
import type { TreeModifiers } from '../src/core/types';

/** Direct unit coverage for the pure balance functions (review finding m18). */
describe('Balance pure functions', () => {
  it('starsForRun thresholds', () => {
    expect(starsForRun(0)).toBe(3);
    expect(starsForRun(1)).toBe(2);
    expect(starsForRun(5)).toBe(2);
    expect(starsForRun(6)).toBe(1);
  });

  it('bpForResult first-clear vs replay tables', () => {
    expect(bpForResult(true, 3)).toBe(30);
    expect(bpForResult(true, 0)).toBe(0);
    expect(bpForResult(false, 3)).toBe(10);
    expect(bpForResult(false, 2)).toBe(5);
    expect(bpForResult(false, 0)).toBe(0);
  });

  it('sellValue floors the refund', () => {
    expect(sellValue(100, 0.7)).toBe(70);
    expect(sellValue(99, BASE_SELL_REFUND)).toBe(69);
  });

  it('towerCost never drops below 1 and respects discounts', () => {
    const mods: TreeModifiers = { ...ZERO_MODIFIERS, towerCost: -0.05 };
    expect(towerCost(100, mods)).toBe(95);
    expect(towerCost(0, mods)).toBe(1);
    expect(towerCost(100, ZERO_MODIFIERS)).toBe(100);
  });

  it('sellRefundRate caps at 1', () => {
    expect(sellRefundRate(ZERO_MODIFIERS)).toBe(BASE_SELL_REFUND);
    const boosted: TreeModifiers = { ...ZERO_MODIFIERS, sellRefund: 0.5 };
    expect(sellRefundRate(boosted)).toBe(1);
  });

  it('spellCooldown never drops below 1s', () => {
    expect(spellCooldown(30, ZERO_MODIFIERS)).toBe(30);
    const fast: TreeModifiers = { ...ZERO_MODIFIERS, spellCooldown: -0.9 };
    expect(spellCooldown(30, fast)).toBeCloseTo(3, 6);
    const worse: TreeModifiers = { ...ZERO_MODIFIERS, spellCooldown: -2 };
    expect(spellCooldown(30, worse)).toBe(1);
  });

  it('waveReward rounds', () => {
    expect(waveReward(21, 1.3)).toBe(27);
  });

  it('computeModifiers sums additive node effects from zero', () => {
    const out = computeModifiers([
      { effects: { damage: 0.1, splash: 2 } },
      { effects: { damage: 0.05 } },
      { effects: {} },
    ]);
    expect(out.damage).toBeCloseTo(0.15, 6);
    expect(out.splash).toBe(2);
    expect(out.range).toBe(0);
    expect(out).not.toBe(ZERO_MODIFIERS);
  });
});