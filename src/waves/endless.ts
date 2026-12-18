import type { MapDef, WaveDef } from '../core/types';
import { enemyById } from '../data';

/**
 * Endless / survival wave generation.
 *
 * The campaign's own waves form the opening; beyond them a deterministic
 * quadratic curve keeps raising the stakes:
 *   - enemy hp grows ~quadratically with the generated-wave index
 *   - the roster ladder climbs from the weakest to the toughest non-boss
 *   - every 5th generated wave is a boss wave
 *   - wave rewards grow linearly (income trails hp, which is the point)
 *
 * Pure + deterministic (no RNG) so runs are reproducible and unit-testable.
 */

/** Total waves in an endless run (campaign waves + generated tail). */
export const ENDLESS_TOTAL_WAVES = 120;

/** Enemy hp multiplier for generated wave `g` (0-based past the campaign). */
export function endlessHpMult(g: number): number {
  return Math.round((1 + 0.09 * g + 0.011 * g * g) * 100) / 100;
}

/** Gold reward for generated wave `g`. */
export function endlessReward(g: number): number {
  return 30 + g * 3;
}

/**
 * The generated tail continues the campaign's escalation rather than
 * restarting at the weakest enemy: curve/ladder indices are offset so the
 * first endless wave is already a step past the final campaign wave.
 */
const TAIL_OFFSET = 6;

const rosterOf = (map: MapDef): string[] => [
  ...new Set(map.waves.flatMap((w) => w.groups.map((gr) => gr.enemy))),
];

/** Non-boss roster of a map, weakest first. */
function ladder(map: MapDef): string[] {
  return rosterOf(map)
    .filter((id) => !enemyById.get(id)?.boss)
    .sort((a, b) => (enemyById.get(a)?.hp ?? 0) - (enemyById.get(b)?.hp ?? 0));
}

/** The map's boss (first boss in its roster, else the toughest enemy). */
function bossOf(map: MapDef): string | null {
  const ids = rosterOf(map);
  const boss = ids.find((id) => enemyById.get(id)?.boss);
  if (boss) return boss;
  return ids.length
    ? ids.reduce((a, b) => ((enemyById.get(a)?.hp ?? 0) >= (enemyById.get(b)?.hp ?? 0) ? a : b))
    : null;
}

/**
 * Build the full endless wave list for a map: its campaign waves unchanged,
 * then `total - campaign` generated waves on the scaling curve.
 */
export function generateEndlessWaves(map: MapDef, total = ENDLESS_TOTAL_WAVES): WaveDef[] {
  const out: WaveDef[] = map.waves.map((w) => ({
    ...w,
    groups: w.groups.map((g) => ({ ...g })),
  }));
  const ladderIds = ladder(map);
  const boss = bossOf(map);
  const extra = Math.max(0, total - map.waves.length);

  for (let g = 0; g < extra; g++) {
    const e = g + TAIL_OFFSET;
    const hpMult = endlessHpMult(e);
    const reward = endlessReward(g);
    const isBossWave = g % 5 === 4;
    const groups: WaveDef['groups'] = [];

    const tier = ladderIds.length
      ? ladderIds[Math.min(ladderIds.length - 1, Math.floor(e / 3))]
      : null;

    if (isBossWave && boss) {
      groups.push({ enemy: boss, count: 1 + Math.floor(e / 10), interval: 2, delay: 0 });
      if (tier) {
        groups.push({
          enemy: tier,
          count: Math.min(24, 4 + Math.floor(e * 0.3)),
          interval: 0.5,
          delay: 1.5,
        });
      }
    } else if (tier) {
      groups.push({
        enemy: tier,
        count: Math.min(34, 6 + Math.floor(e * 0.7)),
        interval: 0.45,
        delay: 0,
      });
    }

    // guard against a degenerate empty wave (shouldn't happen with valid data)
    if (groups.length === 0) {
      groups.push({ enemy: 'gearling', count: 8, interval: 0.4, delay: 0 });
    }

    out.push({ groups, reward, hpMult });
  }

  return out;
}