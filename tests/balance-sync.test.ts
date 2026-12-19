import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { DIFFS, MAP_FILES, START_GOLD } from '../scripts/balance-constants.mjs';
import { DIFFICULTIES } from '../src/core/Difficulty';
import { PREP_GOLD } from '../src/core/Balance';
import { MAPS } from '../src/data';

/**
 * Review finding m16: the balance CLI used to carry its own stale copy of
 * the difficulty multipliers and a two-map-short campaign list. The numbers
 * now live in scripts/balance-constants.mjs (shared by CLI + this test);
 * this test pins them to the game's real DIFFICULTIES and map set so either
 * side changing alone fails CI.
 */
describe('balance constants stay in sync', () => {
  it('master multipliers match DIFFICULTIES', () => {
    const master = DIFFS.find((d) => d.name === 'master');
    expect(master).toBeDefined();
    expect(master!.hpMult).toBe(DIFFICULTIES.master.hp);
    expect(master!.speedMult).toBe(DIFFICULTIES.master.speed);
    expect(master!.goldMult).toBe(DIFFICULTIES.master.gold);
  });

  it('engineer is the unmodified baseline', () => {
    const eng = DIFFS.find((d) => d.name === 'engineer');
    expect(eng).toBeDefined();
    expect(eng!.hpMult).toBe(DIFFICULTIES.engineer.hp);
    expect(eng!.speedMult).toBe(DIFFICULTIES.engineer.speed);
    expect(eng!.goldMult).toBe(DIFFICULTIES.engineer.gold);
  });

  it('CLI covers every campaign map (exact id bijection)', () => {
    expect(MAP_FILES).toHaveLength(MAPS.length);
    const fileIds = MAP_FILES.map((file) => {
      const map = JSON.parse(readFileSync(`src/data/maps/${file}.json`, 'utf8')) as { id: string };
      return map.id;
    });
    // sorted comparison catches swaps as well as omissions
    expect([...fileIds].sort()).toEqual(MAPS.map((m) => m.id).sort());
  });

  it('balance CLI imports the shared constants (no private copy)', () => {
    const src = readFileSync('scripts/balance-sim.mjs', 'utf8');
    expect(src).toContain("from './balance-constants.mjs'");
    expect(src).not.toMatch(/hpMult: 1\.3/);
  });

  it('CLI START_GOLD matches the live PREP_GOLD (review R16)', () => {
    // the starting purse used to be duplicated in BattleScene, BattleSim and
    // the balance model with no drift guard; PREP_GOLD (src/core/Balance.ts)
    // is now the single source and START_GOLD the CLI copy — this pin fails
    // CI if either side changes alone
    expect(START_GOLD).toBe(PREP_GOLD);
    // and the model must consume the shared copy, not a private literal
    const modelSrc = readFileSync('scripts/balance-model.mjs', 'utf8');
    expect(modelSrc).toContain("from './balance-constants.mjs'");
    expect(modelSrc).not.toMatch(/START_GOLD:\s*220/);
  });
});
