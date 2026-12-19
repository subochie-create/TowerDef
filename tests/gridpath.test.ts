import { describe, expect, it } from 'vitest';
import {
  cellIndex,
  cellCenter,
  createGridState,
  findPath,
  isPlacementValid,
  routeFor,
  nearestOpenCell,
  worldToCell,
  type GridState,
} from '../src/pathing/GridPath';
import { GRID } from '../src/core/types';

function emptyGrid(): GridState {
  return createGridState([], [
    { col: 0, row: 4 },
  ], [
    { col: GRID.cols - 1, row: 4 },
  ]);
}

describe('grid basics', () => {
  it('cellIndex/cellCenter round-trip', () => {
    const grid = emptyGrid();
    const idx = cellIndex(3, 5, grid.cols);
    const c = cellCenter(idx, grid);
    const cell = worldToCell(c.x, c.y, grid);
    expect(cell).toEqual({ col: 3, row: 5 });
  });
});

describe('findPath (A*)', () => {
  it('finds a straight route on an empty grid', () => {
    const grid = emptyGrid();
    const path = findPath(grid, cellIndex(0, 4, grid.cols), cellIndex(19, 4, grid.cols));
    expect(path).not.toBeNull();
    expect(path![0]).toBe(cellIndex(0, 4, grid.cols));
    expect(path![path!.length - 1]).toBe(cellIndex(19, 4, grid.cols));
    // 4-directional straight line = 19 steps
    expect(path!.length).toBe(20);
  });

  it('routes around terrain', () => {
    const grid = createGridState(
      [
        { col: 5, row: 3 },
        { col: 5, row: 4 },
        { col: 5, row: 5 },
      ],
      [{ col: 0, row: 4 }],
      [{ col: 19, row: 4 }],
    );
    const path = findPath(grid, cellIndex(0, 4, grid.cols), cellIndex(19, 4, grid.cols));
    expect(path).not.toBeNull();
    // Must detour around the wall at col 5
    const goesAround = path!.some((idx) => {
      const col = idx % grid.cols;
      const row = Math.floor(idx / grid.cols);
      return col === 5 && row !== 4;
    });
    expect(goesAround).toBe(true);
  });

  it('returns null when the goal is walled off', () => {
    // Surround the goal cell (19,4) with terrain — no route can exist.
    const grid = createGridState(
      [
        { col: 18, row: 4 },
        { col: 19, row: 3 },
        { col: 19, row: 5 },
      ],
      [{ col: 0, row: 4 }],
      [{ col: 19, row: 4 }],
    );
    const path = findPath(grid, cellIndex(0, 4, grid.cols), cellIndex(19, 4, grid.cols));
    expect(path).toBeNull();
  });

  it('routes around a single blocked cell on an open grid', () => {
    const grid = emptyGrid();
    grid.towers.add(cellIndex(10, 4, grid.cols));
    const path = findPath(grid, cellIndex(0, 4, grid.cols), cellIndex(19, 4, grid.cols));
    expect(path).not.toBeNull();
    expect(path!.length).toBeGreaterThan(20); // detour costs extra steps
  });

  it('rejects a blocked start cell (symmetric with the goal check)', () => {
    // R1: a blocked start used to "succeed" by beginning the search inside
    // the blocked cell, which made entry cells buildable on open maps.
    const grid = emptyGrid();
    const start = cellIndex(0, 4, grid.cols);
    grid.towers.add(start);
    expect(findPath(grid, start, cellIndex(19, 4, grid.cols))).toBeNull();
    // ordering pin: the blocked check precedes the start===goal shortcut
    expect(findPath(grid, start, start)).toBeNull();
  });
});

describe('isPlacementValid (no-full-block rule)', () => {
  it('allows placements that keep a route', () => {
    const grid = emptyGrid();
    // Placing at row 3 leaves rows 0..2 and 5..8 open — plenty of room.
    expect(isPlacementValid(grid, cellIndex(5, 3, grid.cols))).toBe(true);
  });

  it('rejects a placement that would fully wall off the goal', () => {
    // Corridor map: only passable cells are row 4 between two wall columns.
    const walls = [];
    for (let row = 0; row < GRID.rows; row++) {
      if (row !== 4) {
        walls.push({ col: 9, row });
      }
    }
    const grid = createGridState(walls, [{ col: 0, row: 4 }], [{ col: 19, row: 4 }]);
    // The corridor cell (9,4) is the only route — building there must be rejected.
    expect(isPlacementValid(grid, cellIndex(9, 4, grid.cols))).toBe(false);
    // Building somewhere irrelevant is fine.
    expect(isPlacementValid(grid, cellIndex(2, 0, grid.cols))).toBe(true);
  });

  it('checks every entry on multi-entry maps', () => {
    const grid = createGridState(
      [],
      [
        { col: 0, row: 0 },
        { col: 0, row: 8 },
      ],
      [{ col: 19, row: 4 }],
    );
    // A full vertical wall at col 10 except nothing — blocking must keep both entries routed.
    // Place towers to nearly wall col 10, leaving only row 4:
    for (let row = 0; row < GRID.rows; row++) {
      if (row === 4) continue;
      // Simulate already-placed towers along col 10 except the corridor cell.
      grid.towers.add(cellIndex(10, row, grid.cols));
    }
    // Now the last free cell in the wall must be rejected.
    expect(isPlacementValid(grid, cellIndex(10, 4, grid.cols))).toBe(false);
  });

  it('never allows building on entry or goal cells (R1)', () => {
    const grid = emptyGrid();
    // entry cell (0,4) and goal cell (19,4) are untouchable spawn points
    expect(isPlacementValid(grid, cellIndex(0, 4, grid.cols))).toBe(false);
    expect(isPlacementValid(grid, cellIndex(19, 4, grid.cols))).toBe(false);
    // an adjacent ordinary cell is still fine
    expect(isPlacementValid(grid, cellIndex(1, 4, grid.cols))).toBe(true);
  });
});

describe('routeFor', () => {
  it('returns pixel waypoints for a route', () => {
    const grid = emptyGrid();
    const route = routeFor(grid, cellIndex(0, 4, grid.cols), cellIndex(19, 4, grid.cols));
    expect(route).not.toBeNull();
    expect(route!.length).toBe(20);
    expect(route![0].y).toBe(cellCenter(cellIndex(0, 4, grid.cols), grid).y);
  });
});

describe('nearestOpenCell', () => {
  it('snaps to a walkable cell', () => {
    const grid = createGridState([{ col: 3, row: 3 }], [], []);
    const blockedIdx = cellIndex(3, 3, grid.cols);
    const snapped = nearestOpenCell(grid, cellCenter(blockedIdx, grid).x, cellCenter(blockedIdx, grid).y);
    expect(snapped).not.toBe(blockedIdx);
    expect(grid.terrain.has(snapped)).toBe(false);
  });
});
