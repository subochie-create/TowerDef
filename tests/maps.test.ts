import { describe, expect, it } from 'vitest';
import { MAPS } from '../src/data';
import {
  cellIndex,
  createGridState,
  routeFor,
  isPlacementValid,
} from '../src/pathing/GridPath';

describe('campaign map routability', () => {
  for (const map of MAPS) {
    if (map.type !== 'open') continue;

    it(`map ${map.id}: every entry can reach every goal on the bare grid`, () => {
      const g = map.grid!;
      const grid = createGridState(g.blocked, g.entries, g.goals);
      for (const entry of g.entries) {
        for (const goal of g.goals) {
          const route = routeFor(
            grid,
            cellIndex(entry.col, entry.row, grid.cols),
            cellIndex(goal.col, goal.row, grid.cols),
          );
          expect(route, `${map.id} ${entry.col},${entry.row} → ${goal.col},${goal.row}`).not.toBeNull();
          expect(route!.length).toBeGreaterThan(1);
        }
      }
    });

    it(`map ${map.id}: terrain cells are not entries/goals`, () => {
      const g = map.grid!;
      const terrain = new Set(g.blocked.map((c) => `${c.col},${c.row}`));
      for (const c of [...g.entries, ...g.goals]) {
        expect(terrain.has(`${c.col},${c.row}`)).toBe(false);
      }
    });

    it(`map ${map.id}: entry and goal cells are never buildable (R1)`, () => {
      // maze-TD promise: spawn points are untouchable. Blocked-start A* used
      // to let towers be built on entry cells on every open map.
      const g = map.grid!;
      const grid = createGridState(g.blocked, g.entries, g.goals);
      for (const c of [...g.entries, ...g.goals]) {
        const idx = cellIndex(c.col, c.row, grid.cols);
        expect(isPlacementValid(grid, idx), `${map.id} cell ${c.col},${c.row}`).toBe(false);
      }
    });

    it(`map ${map.id}: at least some placements are valid and some are not`, () => {
      const g = map.grid!;
      const grid = createGridState(g.blocked, g.entries, g.goals);
      let valid = 0;
      for (let row = 0; row < grid.rows; row++) {
        for (let col = 0; col < grid.cols; col++) {
          const idx = cellIndex(col, row, grid.cols);
          if (grid.terrain.has(idx)) continue;
          if (isPlacementValid(grid, idx)) valid++;
        }
      }
      // The maze must leave real building room, but never the whole grid.
      expect(valid).toBeGreaterThan(grid.cols * grid.rows * 0.3);
      expect(valid).toBeLessThan(grid.cols * grid.rows);
    });
  }
});
