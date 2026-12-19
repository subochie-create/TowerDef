/**
 * Balance model — coarse analytical sanity check for campaign data.
 *
 * It does NOT simulate the real game; it approximates, per wave:
 *   requiredDPS    = effective wave HP / (spawn window + longest traverse)
 *   obtainableDPS  = cumulative gold by that wave × DPS-per-gold × uptime × group factor
 *
 * Approximations (deliberate, documented):
 * - armor ≈ +8.3% effective HP per armor point (vs. mid-tier hit sizes)
 * - open-field path length ≈ Manhattan(entry→goal) × 1.25 detour factor
 * - DPS-per-gold uses tier-1 reference values weighted across the tower pool
 * - air waves are checked against the air-capable share of the tower pool
 *
 * Purpose: catch data regressions and gross imbalance (impossible waves,
 * trivial waves), not fine-tune. Fine balance comes from playtests.
 */
import { START_GOLD } from './balance-constants.mjs';

export const MODEL = {
  // shared with the live game via balance-constants.mjs (drift test pins
  // it to PREP_GOLD in src/core/Balance.ts — review R16)
  START_GOLD,
  /** weighted tier-1 single-target DPS per gold across the pool */
  DPS_PER_GOLD: 0.25,
  /** placement/coverage/uptime loss factor */
  UPTIME: 0.65,
  /** share of spend assumed to go to air-capable towers */
  AIR_SHARE: 0.55,
  /** splash/chain value vs group sizes, capped */
  GROUP_FACTOR_CAP: 1.5,
  /** gold the player is assumed NOT to have spent by a given wave */
  SPEND_LAG: 0.85,
  HARD_RATIO: 1.0,
  CRITICAL_RATIO: 1.3,
  TRIVIAL_RATIO: 0.12,
};

function polylineLength(points) {
  let len = 0;
  for (let i = 1; i < points.length; i++) {
    len += Math.hypot(points[i].x - points[i - 1].x, points[i].y - points[i - 1].y);
  }
  return len;
}

/** Average enemy travel distance for a map (px). */
export function averagePathLength(map) {
  if (map.type === 'fixed') {
    const lens = map.paths.map(polylineLength);
    return lens.reduce((a, b) => a + b, 0) / lens.length;
  }
  // open field: Manhattan distance entry→goal × detour factor
  const g = map.grid;
  const tile = 64;
  let sum = 0;
  for (const e of g.entries) {
    for (const goal of g.goals) {
      sum += (Math.abs(e.col - goal.col) + Math.abs(e.row - goal.row)) * tile * 1.25;
    }
  }
  return sum / (g.entries.length * g.goals.length);
}

/**
 * Analyze one map. Returns per-wave rows:
 * { wave, required, obtainable, airRequired, airObtainable, flags[] }
 * flags: CRITICAL | HARD | TRIVIAL | AIR-CRITICAL | AIR-HARD
 */
export function analyzeMap(map, enemies, opts = {}) {
  const {
    hpMult = 1,
    speedMult = 1,
    goldMult = 1,
    startGold = MODEL.START_GOLD,
  } = opts;

  const byId = new Map(enemies.map((e) => [e.id, e]));
  const len = averagePathLength(map);

  let cumulativeGold = startGold * goldMult;
  const rows = [];

  map.waves.forEach((wave, wi) => {
    let totalHP = 0;
    let airHP = 0;
    let count = 0;
    let groups = 0;
    let killGold = 0;
    let spawnWindow = 0;
    let maxTraverse = 0;

    for (const g of wave.groups) {
      const def = byId.get(g.enemy);
      if (!def) continue;
      groups += 1;
      count += g.count;
      killGold += def.gold * g.count;

      // armor approximation: +8.3% effective HP per point
      const hp = def.hp * hpMult * (1 + def.armor / 12);
      totalHP += hp * g.count;
      if (def.flying) airHP += hp * g.count;

      spawnWindow = Math.max(spawnWindow, g.delay + (g.count - 1) * g.interval);
      maxTraverse = Math.max(maxTraverse, len / (def.speed * speedMult));
    }

    const windowSec = spawnWindow + maxTraverse;
    const required = totalHP / windowSec;
    const airRequired = airHP > 0 ? airHP / windowSec : 0;

    const avgGroup = count / Math.max(1, groups);
    const groupFactor = Math.min(
      MODEL.GROUP_FACTOR_CAP,
      1 + Math.max(0, avgGroup - 1) * 0.06,
    );
    const obtainable =
      cumulativeGold * MODEL.SPEND_LAG * MODEL.DPS_PER_GOLD * MODEL.UPTIME * groupFactor;
    const airObtainable = obtainable * MODEL.AIR_SHARE;

    const flags = [];
    if (required > obtainable * MODEL.CRITICAL_RATIO) flags.push('CRITICAL');
    else if (required > obtainable * MODEL.HARD_RATIO) flags.push('HARD');
    else if (required < obtainable * MODEL.TRIVIAL_RATIO) flags.push('TRIVIAL');
    if (airRequired > airObtainable * MODEL.CRITICAL_RATIO) flags.push('AIR-CRITICAL');
    else if (airRequired > airObtainable * MODEL.HARD_RATIO) flags.push('AIR-HARD');

    rows.push({
      wave: wi + 1,
      required: Math.round(required),
      obtainable: Math.round(obtainable),
      airRequired: Math.round(airRequired),
      airObtainable: Math.round(airObtainable),
      flags,
    });

    // income from this wave funds the next one
    cumulativeGold += (killGold + wave.reward) * goldMult;
  });

  return rows;
}
