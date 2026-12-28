/**
 * Headless battle simulator (Stage A of docs/history/IMPROVEMENT_PLAN.md).
 *
 * Runs the REAL combat classes (Enemy/Tower/Projectile/WaveDirector/grid
 * pathing) against a stub scene, with a simplified battle loop that mirrors
 * BattleScene's rules: distance-along-track movement, targeting modes,
 * projectile travel, splash/status resolution, kill + wave economy.
 *
 * Documented simplifications vs the live game:
 *  - perks are APPROXIMATED, not ignored: every 3rd wave the shared tower
 *    multiplier object steps up (damage ×1.1, fire rate ×1.06) — a
 *    cumulative mid-range pick, not the real choose-1-of-3;
 *  - intermissions are instant (gold spend phase runs between waves);
 *  - open-map towers cover the route but never maze it (no re-routing);
 *  - open-map routes always target goals[0] — safe while every open map
 *    ships exactly one goal (pinned by the data tests);
 *  - support auras are wired (bestAura, same as BattleScene) but no sim
 *    composition fields a workshop today, so the aura path is untested here.
 */
import type Phaser from 'phaser';
import { DIFFICULTIES, type DifficultyId } from '../core/Difficulty';
import { starsForRun, towerCost, waveReward, PREP_GOLD, ZERO_MODIFIERS } from '../core/Balance';
import {
  GAME_W,
  PLAY_BOTTOM,
  PLAY_TOP,
  type MapDef,
  type Point,
  type TowerDef,
} from '../core/types';
import { enemyById, mapById, towerById } from '../data';
import { Enemy } from '../entities/Enemy';
import { Projectile, type ProjectileSpec } from '../entities/Projectile';
import { Tower } from '../entities/Tower';
import { bestAura } from '../entities/Auras';
import {
  cellCenter,
  cellIndex,
  createGridState,
  routeFor,
  worldToCell,
  type GridState,
} from '../pathing/GridPath';
import { WaypointPath } from '../pathing/WaypointPath';
import { WaveDirector } from '../waves/WaveDirector';
import { mockScene } from './mockScene';

const DT = 1 / 30;
const MAX_ITER = 120_000;

/**
 * Guarded data lookups: the CLI feeds ids from the map-file list, so these
 * should never fire — but a clear error beats a cryptic TypeError if the sim
 * is ever exposed to user input (review R20.3).
 */
function requireMap(mapId: string): MapDef {
  const map = mapById.get(mapId);
  if (!map) throw new Error(`runSim: unknown mapId "${mapId}"`);
  return map;
}

function requireTower(id: string): TowerDef {
  const def = towerById.get(id);
  if (!def) throw new Error(`runSim: unknown tower id "${id}"`);
  return def;
}

export interface SimResult {
  mapId: string;
  difficulty: DifficultyId;
  comp: string;
  won: boolean;
  stars: number;
  leaks: number;
  waveReached: number;
  goldLeft: number;
  towersBuilt: number;
  towerDamage: Record<string, number>;
}

export interface SimOptions {
  mapId: string;
  difficulty: DifficultyId;
  comp: string;
}

// ------------------------------------------------------------- compositions

export function compositions(mapId: string): Record<string, string[]> {
  const map = requireMap(mapId);
  const air = map.waves.some((w) =>
    w.groups.some((g) => enemyById.get(g.enemy)?.flying),
  );
  return {
    basic: air
      ? ['rivet', 'rivet', 'cannon', 'arc', 'cannon']
      : ['rivet', 'rivet', 'cannon', 'cryo', 'cannon'],
    balanced: air
      ? ['rivet', 'rivet', 'cannon', 'arc', 'flak', 'cannon', 'longbarrel']
      : ['rivet', 'rivet', 'cannon', 'arc', 'cannon', 'chem', 'longbarrel'],
    elite: air
      ? ['rivet', 'cannon', 'arc', 'flak', 'cannon', 'longbarrel', 'cryo', 'flak']
      : ['rivet', 'cannon', 'chem', 'cannon', 'longbarrel', 'cryo', 'chem', 'cannon'],
  };
}

// ------------------------------------------------------------------ anchors

/** Perpendicular offsets along the path (fixed maps). */
function fixedAnchors(mapId: string, count: number): Point[] {
  const map = requireMap(mapId);
  const paths = map.paths.map((p) => new WaypointPath(p));
  const w = map.pathWidth;
  const out: Point[] = [];
  for (let i = 0; i < count; i++) {
    const track = paths[i % paths.length];
    const frac = 0.12 + (0.76 * (i + 0.5)) / count;
    for (let attempt = 0; attempt < 24 && out.length <= i; attempt++) {
      const f = frac + (attempt % 2 === 0 ? 1 : -1) * Math.floor(attempt / 2) * 0.02;
      if (f < 0.05 || f > 0.95) continue;
      const pos = track.positionAt(f * track.totalLength);
      const side = attempt % 4 < 2 ? 1 : -1;
      const off = w / 2 + 26;
      const nx = -Math.sin(pos.angle) * off * side;
      const ny = Math.cos(pos.angle) * off * side;
      const x = pos.x + nx;
      const y = pos.y + ny;
      if (y < PLAY_TOP + 20 || y > PLAY_BOTTOM - 20 || x < 20 || x > GAME_W - 20) continue;
      const clear = paths.every((p) => !p.isWithin(x, y, w / 2 + 22));
      const near = out.some((o) => Math.hypot(o.x - x, o.y - y) < 40);
      if (clear && !near) out.push({ x, y });
    }
  }
  return out;
}

/** Empty cells nearest the entry→goal routes (open maps).
 *  Multi-entry maps: cells covering several routes win (chokepoint play),
 *  ties broken by distance to the nearest route. */
function openAnchors(mapId: string, count: number): { x: number; y: number; cell: number }[] {
  const map = requireMap(mapId);
  const grid = createGridState(map.grid!.blocked, map.grid!.entries, map.grid!.goals);
  const routes: Point[][] = [];
  for (const entry of grid.entries) {
    const entryIdx = cellIndex(entry.col, entry.row, grid.cols);
    for (const goal of grid.goals) {
      const goalIdx = cellIndex(goal.col, goal.row, grid.cols);
      const route = routeFor(grid, entryIdx, goalIdx);
      if (route) routes.push(route);
    }
  }
  // air maps: flyers ignore the maze — score straight flight lines too
  const airRoutes: Point[][] = [];
  const hasAir = map.waves.some((w) =>
    w.groups.some((g) => enemyById.get(g.enemy)?.flying),
  );
  if (hasAir) {
    // single-goal assumption: every open map ships exactly one goal (pinned
    // by tests/data.test.ts); air routes fly straight at it
    const goal0 = grid.goals[0];
    const goalCenter = cellCenter(cellIndex(goal0.col, goal0.row, grid.cols), grid);
    for (const entry of grid.entries) {
      const entryCenter = cellCenter(cellIndex(entry.col, entry.row, grid.cols), grid);
      airRoutes.push([
        { x: entryCenter.x - grid.tile, y: entryCenter.y },
        { x: goalCenter.x + grid.tile, y: goalCenter.y },
      ]);
    }
  }
  const routeCells = new Set<number>();
  for (const route of routes) {
    for (const p of route) {
      const c = worldToCell(p.x, p.y, grid);
      routeCells.add(cellIndex(c.col, c.row, grid.cols));
    }
  }
  routes.push(...airRoutes);
  const distTo = (route: Point[], p: Point): number => {
    let best = Infinity;
    for (let i = 1; i < route.length; i++) {
      const a = route[i - 1];
      const b = route[i];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const lenSq = dx * dx + dy * dy || 1;
      const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / lenSq));
      const d = Math.hypot(p.x - (a.x + dx * t), p.y - (a.y + dy * t));
      if (d < best) best = d;
    }
    return best;
  };
  const candidates: { x: number; y: number; cell: number; minD: number; cover: number }[] = [];
  for (let row = 0; row < grid.rows; row++) {
    for (let col = 0; col < grid.cols; col++) {
      const cell = cellIndex(col, row, grid.cols);
      if (grid.terrain.has(cell) || routeCells.has(cell)) continue;
      const p = cellCenter(cell, grid);
      let minD = Infinity;
      let cover = 0;
      for (const route of routes) {
        const d = distTo(route, p);
        if (d < minD) minD = d;
        if (d <= 88) cover++;
      }
      if (minD >= 26 && minD <= 88) candidates.push({ x: p.x, y: p.y, cell, minD, cover });
    }
  }
  candidates.sort((a, b) => b.cover - a.cover || a.minD - b.minD);
  const out: { x: number; y: number; cell: number }[] = [];
  for (const c of candidates) {
    if (out.length >= count) break;
    if (out.some((o) => Math.hypot(o.x - c.x, o.y - c.y) < 44)) continue;
    out.push({ x: c.x, y: c.y, cell: c.cell });
  }
  return out;
}

// --------------------------------------------------------------------- sim

export function runSim(opts: SimOptions): SimResult {
  const map = requireMap(opts.mapId);
  const diff = DIFFICULTIES[opts.difficulty];
  const scene = mockScene(false) as unknown as Phaser.Scene;
  const mods = ZERO_MODIFIERS;
  const perks = { damage: 1, fireRate: 1, range: 1 };

  let grid: GridState | null = null;
  const tracks: WaypointPath[] = [];
  if (map.type === 'fixed') {
    tracks.push(...map.paths.map((p) => new WaypointPath(p)));
  } else {
    grid = createGridState(map.grid!.blocked, map.grid!.entries, map.grid!.goals);
  }
  const entryCount = map.type === 'fixed' ? tracks.length : grid!.entries.length;
  const director = new WaveDirector(map.waves, entryCount);

  const comp = compositions(opts.mapId)[opts.comp] ?? [];
  const anchors =
    map.type === 'fixed'
      ? fixedAnchors(opts.mapId, comp.length).map((p) => ({ x: p.x, y: p.y, cell: -1 }))
      : openAnchors(opts.mapId, comp.length);

  const towers: Tower[] = [];
  const towerDamage: Record<string, number> = {};
  let gold = Math.round(PREP_GOLD * diff.gold);
  let integrity = diff.integrity;
  let leaks = 0;

  // spend phase: place what we can afford (cheapest first), then put surplus
  // gold into upgrades of what's already standing
  const queue = [...comp].sort(
    (a, b) => towerCost(requireTower(a).buildCost, mods) - towerCost(requireTower(b).buildCost, mods),
  );
  const costOf = (id: string): number => towerCost(requireTower(id).buildCost, mods);
  const spend = (): void => {
    let placed = true;
    while (placed) {
      placed = false;
      for (let i = 0; i < queue.length; i++) {
        if (towers.length >= anchors.length) break;
        const cost = costOf(queue[i]);
        if (gold < cost) continue;
        gold -= cost;
        const spot = anchors[towers.length];
        const def = requireTower(queue[i]);
        const t = new Tower(scene, def, spot.x, spot.y, spot.cell, mods, perks);
        towers.push(t);
        queue.splice(i, 1);
        placed = true;
        break;
      }
    }
    // upgrade only when nothing left in the queue is affordable (or the
    // anchor slots ran out) — otherwise placements come first
    const blocked = queue.length === 0 || queue.every((id) => gold < costOf(id));
    if (blocked || towers.length >= anchors.length) {
      for (const t of towers) {
        while (!t.maxTier && (t.upgradeCost ?? 0) <= gold) {
          gold -= t.upgradeCost ?? 0;
          t.applyUpgrade();
        }
      }
    }
    refreshAuras(towers);
  };

  const refreshAuras = (list: Tower[]): void => {
    const sources = list
      .filter((t) => t.isSupport)
      .map((t) => ({
        x: t.x,
        y: t.y,
        radius: t.support?.auraRadius ?? 0,
        fireRateBonus: t.support?.fireRateBonus ?? 0,
        rangeBonus: t.support?.rangeBonus ?? 0,
      }));
    for (const t of list) {
      if (t.isSupport) {
        t.auraFireRate = 0;
        t.auraRange = 0;
        continue;
      }
      const bonus = bestAura(sources, t);
      t.auraFireRate = bonus.fireRate;
      t.auraRange = bonus.range;
    }
  };

  const enemies: Enemy[] = [];
  const shots: { p: Projectile; tower: Tower }[] = [];

  const spawn = (enemyId: string, entryIndex: number): void => {
    const def = enemyById.get(enemyId);
    if (!def) return;
    let track: WaypointPath;
    if (map.type === 'fixed') {
      track = tracks[entryIndex % tracks.length];
    } else {
      const g = grid!;
      const entry = g.entries[entryIndex % g.entries.length];
      // single-goal assumption (pinned by tests/data.test.ts)
      const goal = g.goals[0];
      const entryIdx = cellIndex(entry.col, entry.row, g.cols);
      const goalIdx = cellIndex(goal.col, goal.row, g.cols);
      const entryCenter = cellCenter(entryIdx, g);
      const start: Point = { x: entryCenter.x - g.tile, y: entryCenter.y };
      if (def.flying) {
        const goalCenter = cellCenter(goalIdx, g);
        track = new WaypointPath([start, { x: goalCenter.x + g.tile, y: goalCenter.y }]);
      } else {
        const route = routeFor(g, entryIdx, goalIdx);
        if (!route) return;
        track = new WaypointPath([start, ...route]);
      }
    }
    enemies.push(new Enemy(scene, def, track, diff.hp, diff.speed));
  };

  const fire = (tower: Tower, target: Enemy): void => {
    if (tower.def.instant) {
      const jumps = tower.stats.chainJumps ?? 1;
      const falloff = tower.stats.chainFalloff ?? 0.75;
      let cur: Enemy | null = target;
      let dmg = tower.damage;
      const hit = new Set<Enemy>([target]);
      for (let j = 0; j < jumps && cur; j++) {
        cur.applyHit(dmg);
        towerDamage[tower.def.id] = (towerDamage[tower.def.id] ?? 0) + dmg;
        dmg *= falloff;
        let next: Enemy | null = null;
        let bestD = 110;
        for (const e of enemies) {
          if (!e.alive || hit.has(e)) continue;
          if (e.def.flying && !tower.def.targetsAir) continue;
          const d = Math.hypot(e.position.x - cur.position.x, e.position.y - cur.position.y);
          if (d < bestD) {
            bestD = d;
            next = e;
          }
        }
        if (!next) break;
        hit.add(next);
        cur = next;
      }
      return;
    }
    const s = tower.stats;
    const spec: ProjectileSpec = {
      speed: tower.def.projectileSpeed,
      color: tower.def.color,
      radius: 5,
      damage: tower.damage,
      pierce: s.armorPierce,
      splashRadius: tower.splashRadius > 0 ? tower.splashRadius : undefined,
      slow: s.slowFactor ? { factor: s.slowFactor, duration: s.slowDuration ?? 1 } : undefined,
      poison: s.poisonDps ? { dps: s.poisonDps, duration: s.poisonDuration ?? 1 } : undefined,
      splashHitsAir: tower.def.targetsAir,
      splashHitsGround: tower.def.targetsGround,
    };
    const p = new Projectile(scene, tower.x, tower.y - 10, target, spec);
    shots.push({ p, tower });
  };

  const resolve = (shot: { p: Projectile; tower: Tower }): void => {
    const p = shot.p;
    const spec = p.spec;
    const record = (dmg: number): void => {
      towerDamage[shot.tower.def.id] = (towerDamage[shot.tower.def.id] ?? 0) + dmg;
    };
    if (spec.splashRadius) {
      for (const e of enemies) {
        if (!e.alive) continue;
        if (e.def.flying && !spec.splashHitsAir) continue;
        if (!e.def.flying && !spec.splashHitsGround) continue;
        const d = Math.hypot(e.position.x - p.x, e.position.y - p.y);
        if (d <= spec.splashRadius + e.def.radius) {
          e.applyHit(spec.damage, spec.pierce);
          record(spec.damage);
          if (spec.slow) e.applySlow(spec.slow.factor, spec.slow.duration);
          if (spec.poison) e.applyPoison(spec.poison.dps, spec.poison.duration);
        }
      }
    } else if (p.target && p.target.alive) {
      p.target.applyHit(spec.damage, spec.pierce);
      record(spec.damage);
      if (spec.slow) p.target.applySlow(spec.slow.factor, spec.slow.duration);
      if (spec.poison) p.target.applyPoison(spec.poison.dps, spec.poison.duration);
    }
  };

  // ------------------------------------------------------------- main loop
  let phase: 'spend' | 'wave' = 'spend';
  let won = false;
  let iter = 0;
  while (iter++ < MAX_ITER) {
    if (phase === 'spend') {
      spend();
      if (!director.startNextWave()) {
        won = true;
        break;
      }
      phase = 'wave';
    }

    for (const s of director.update(DT)) spawn(s.enemyId, s.entryIndex);

    for (const e of enemies) if (e.alive) e.update(DT);

    // sweep dead/leaked
    const kept: Enemy[] = [];
    for (const e of enemies) {
      if (e.dead) {
        gold += Math.round(e.def.gold * diff.gold);
        continue;
      }
      if (e.leaked) {
        leaks++;
        integrity -= e.def.leakCost;
        continue;
      }
      kept.push(e);
    }
    enemies.length = 0;
    enemies.push(...kept);

    for (const t of towers) {
      const target = t.update(DT, enemies);
      if (target) fire(t, target);
    }

    const keptShots: typeof shots = [];
    for (const shot of shots) {
      if (shot.p.update(DT)) resolve(shot);
      else keptShots.push(shot);
    }
    shots.length = 0;
    shots.push(...keptShots);

    if (integrity <= 0) break;

    if (director.isWaveComplete(enemies.length)) {
      if (director.waveIndex >= director.totalWaves - 1) {
        won = true;
        break;
      }
      const wave = director.currentWave!;
      gold += waveReward(wave.reward, diff.gold);
      // approximate the rogue-lite perk (real game: choose 1 of 3 every 3rd
      // wave): apply a mid-range pick cumulatively so the sim isn't biased
      // against maps that rely on perk scaling. NB: `perks` is shared BY
      // REFERENCE with every Tower (Tower.ts reads the mults live) — a future
      // Tower that copied the mults would silently stop benefiting (R20.1).
      const waveNumber = director.waveIndex + 1;
      if (waveNumber % 3 === 0) {
        perks.damage *= 1.1;
        perks.fireRate *= 1.06;
      }
      phase = 'spend';
    }
  }

  for (const t of towers) t.destroy();
  for (const e of enemies) e.destroy();
  for (const s of shots) s.p.destroy();

  return {
    mapId: opts.mapId,
    difficulty: opts.difficulty,
    comp: opts.comp,
    won,
    stars: won ? starsForRun(leaks) : 0,
    leaks,
    waveReached: director.waveIndex + 1,
    goldLeft: Math.floor(gold),
    towersBuilt: towers.length,
    towerDamage,
  };
}