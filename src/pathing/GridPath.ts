import type { Cell, Point } from '../core/types';
import { GRID } from '../core/types';

/**
 * Open-field maze pathing: 4-directional A* over the build grid.
 *
 * Placement rule (classic maze-TD): a tower may never fully block the
 * route — `isPlacementValid` re-runs A* with the candidate cell blocked
 * and requires a path from EVERY entry to EVERY goal. Entry and goal
 * cells themselves are never buildable (spawn points stay untouchable).
 */

export interface GridState {
  cols: number;
  rows: number;
  tile: number;
  offsetX: number;
  offsetY: number;
  /** blocked terrain (immutable per map) */
  terrain: Set<number>;
  /** cells occupied by towers */
  towers: Set<number>;
  entries: Cell[];
  goals: Cell[];
}

export function cellIndex(col: number, row: number, cols: number = GRID.cols): number {
  return row * cols + col;
}

export function cellCenter(idx: number, grid: GridState): Point {
  const col = idx % grid.cols;
  const row = Math.floor(idx / grid.cols);
  return {
    x: grid.offsetX + col * grid.tile + grid.tile / 2,
    y: grid.offsetY + row * grid.tile + grid.tile / 2,
  };
}

export function worldToCell(x: number, y: number, grid: GridState): Cell {
  return {
    col: Math.floor((x - grid.offsetX) / grid.tile),
    row: Math.floor((y - grid.offsetY) / grid.tile),
  };
}

export function inBounds(col: number, row: number, grid: GridState): boolean {
  return col >= 0 && col < grid.cols && row >= 0 && row < grid.rows;
}

function isBlocked(idx: number, grid: GridState, extra?: Set<number>): boolean {
  return grid.terrain.has(idx) || grid.towers.has(idx) || (extra?.has(idx) ?? false);
}

const DIRS = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
] as const;

/**
 * A* from `start` to `goal` cell indices. Returns the cell path
 * (inclusive of both ends) or null when unreachable.
 */
export function findPath(
  grid: GridState,
  start: number,
  goal: number,
  extraBlocked?: Set<number>,
): number[] | null {
  // Both endpoints must be passable — symmetric by design. A blocked start
  // used to "succeed" by beginning the search inside the blocked cell,
  // which made entry cells buildable on open maps (review R1).
  if (isBlocked(start, grid, extraBlocked) || isBlocked(goal, grid, extraBlocked)) return null;
  if (start === goal) return [start];

  const open: number[] = [start];
  const cameFrom = new Map<number, number>();
  const gScore = new Map<number, number>([[start, 0]]);
  const fScore = new Map<number, number>([[start, heuristic(start, goal, grid)]]);
  const closed = new Set<number>();

  while (open.length > 0) {
    // Small grid (<=180 cells): linear min-extraction is plenty fast.
    let bestIdx = 0;
    for (let i = 1; i < open.length; i++) {
      if ((fScore.get(open[i]) ?? Infinity) < (fScore.get(open[bestIdx]) ?? Infinity)) {
        bestIdx = i;
      }
    }
    const current = open.splice(bestIdx, 1)[0];

    if (current === goal) return reconstruct(cameFrom, current);
    closed.add(current);

    const col = current % grid.cols;
    const row = Math.floor(current / grid.cols);
    for (const [dc, dr] of DIRS) {
      const nc = col + dc;
      const nr = row + dr;
      if (!inBounds(nc, nr, grid)) continue;
      const neighbor = cellIndex(nc, nr, grid.cols);
      if (isBlocked(neighbor, grid, extraBlocked) || closed.has(neighbor)) continue;

      const tentative = (gScore.get(current) ?? Infinity) + 1;
      if (tentative < (gScore.get(neighbor) ?? Infinity)) {
        cameFrom.set(neighbor, current);
        gScore.set(neighbor, tentative);
        fScore.set(neighbor, tentative + heuristic(neighbor, goal, grid));
        if (!open.includes(neighbor)) open.push(neighbor);
      }
    }
  }
  return null;
}

function heuristic(a: number, b: number, grid: GridState): number {
  const ac = a % grid.cols;
  const ar = Math.floor(a / grid.cols);
  const bc = b % grid.cols;
  const br = Math.floor(b / grid.cols);
  return Math.abs(ac - bc) + Math.abs(ar - br);
}

function reconstruct(cameFrom: Map<number, number>, current: number): number[] {
  const path = [current];
  let node = current;
  while (cameFrom.has(node)) {
    node = cameFrom.get(node)!;
    path.push(node);
  }
  return path.reverse();
}

/**
 * Full route for one entry→goal pair. Open-field enemies walk the
 * cell-center polyline; flying enemies ignore this entirely.
 */
export function routeFor(
  grid: GridState,
  entryIdx: number,
  goalIdx: number,
  extraBlocked?: Set<number>,
): Point[] | null {
  const cells = findPath(grid, entryIdx, goalIdx, extraBlocked);
  if (!cells) return null;
  return cells.map((c) => cellCenter(c, grid));
}

/**
 * Maze-TD placement rule: blocking `cell` is only allowed if every
 * entry can still reach every goal. Entry and goal cells are never
 * buildable — the blocked-start check in findPath already rejects them,
 * the explicit membership test short-circuits and documents the rule.
 */
export function isPlacementValid(
  grid: GridState,
  cell: number,
  extraBlocked?: Set<number>,
): boolean {
  for (const entry of grid.entries) {
    if (cellIndex(entry.col, entry.row, grid.cols) === cell) return false;
  }
  for (const goal of grid.goals) {
    if (cellIndex(goal.col, goal.row, grid.cols) === cell) return false;
  }
  const blocked = new Set(extraBlocked ?? []);
  blocked.add(cell);
  for (const entry of grid.entries) {
    const eIdx = cellIndex(entry.col, entry.row, grid.cols);
    for (const goal of grid.goals) {
      const gIdx = cellIndex(goal.col, goal.row, grid.cols);
      if (!findPath(grid, eIdx, gIdx, blocked)) return false;
    }
  }
  return true;
}

/** Build a GridState from map data. */
export function createGridState(
  blockedCells: Cell[],
  entries: Cell[],
  goals: Cell[],
): GridState {
  return {
    cols: GRID.cols,
    rows: GRID.rows,
    tile: GRID.tile,
    offsetX: GRID.offsetX,
    offsetY: GRID.offsetY,
    terrain: new Set(blockedCells.map((c) => cellIndex(c.col, c.row, GRID.cols))),
    towers: new Set(),
    entries,
    goals,
  };
}

/** Nearest walkable cell to a world position (for re-pathing mid-cell). */
export function nearestOpenCell(grid: GridState, x: number, y: number): number {
  const { col, row } = worldToCell(x, y, grid);
  for (let radius = 0; radius < Math.max(grid.cols, grid.rows); radius++) {
    for (let dc = -radius; dc <= radius; dc++) {
      for (let dr = -radius; dr <= radius; dr++) {
        if (Math.max(Math.abs(dc), Math.abs(dr)) !== radius) continue;
        const c = col + dc;
        const r = row + dr;
        if (!inBounds(c, r, grid)) continue;
        const idx = cellIndex(c, r, grid.cols);
        if (!isBlocked(idx, grid)) return idx;
      }
    }
  }
  return cellIndex(Math.max(0, Math.min(grid.cols - 1, col)), Math.max(0, Math.min(grid.rows - 1, row)), grid.cols);
}
