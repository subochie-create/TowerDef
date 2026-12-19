import { describe, expect, it } from 'vitest';
import {
  CODEX,
  ENEMIES,
  MAPS,
  PERKS,
  SKILL_NODES,
  SPELLS,
  STORY,
  TOWERS,
  beatById,
  beatsFor,
  codexIdForSpeaker,
  enemyById,
  nodeById,
} from '../src/data';

describe('data integrity', () => {
  it('every tower has exactly 3 tiers with upgrade costs on 1-2', () => {
    for (const t of TOWERS) {
      expect(t.tiers.length, t.id).toBe(3);
      expect(t.tiers[0].upgradeCost, t.id).not.toBeNull();
      expect(t.tiers[1].upgradeCost, t.id).not.toBeNull();
      expect(t.tiers[2].upgradeCost, t.id).toBeNull();
      expect(t.buildCost).toBeGreaterThan(0);
    }
  });

  it('tower ids and enemy ids are unique', () => {
    expect(new Set(TOWERS.map((t) => t.id)).size).toBe(TOWERS.length);
    expect(new Set(ENEMIES.map((e) => e.id)).size).toBe(ENEMIES.length);
  });

  it('every wave references existing enemies', () => {
    for (const map of MAPS) {
      for (const [wi, wave] of map.waves.entries()) {
        for (const group of wave.groups) {
          expect(enemyById.has(group.enemy), `${map.id} wave ${wi + 1}`).toBe(true);
          expect(group.count).toBeGreaterThan(0);
        }
      }
    }
  });

  it('maps have valid structure per type', () => {
    for (const map of MAPS) {
      if (map.type === 'fixed') {
        expect(map.paths.length, map.id).toBeGreaterThan(0);
        for (const path of map.paths) expect(path.length).toBeGreaterThanOrEqual(2);
      } else {
        expect(map.grid, map.id).toBeDefined();
        expect(map.grid!.entries.length).toBeGreaterThan(0);
        // exactly one goal: BattleScene and BattleSim route every ground and
        // air spawn to goals[0] — multi-goal maps would need per-goal routing
        expect(map.grid!.goals.length, map.id).toBe(1);
        // entries on left edge, goals on right edge
        for (const e of map.grid!.entries) expect(e.col).toBe(0);
        for (const g of map.grid!.goals) expect(g.col).toBeGreaterThanOrEqual(18);
      }
      expect(map.waves.length, map.id).toBeGreaterThanOrEqual(5);
    }
  });

  it('fixed maps keep paths inside the playfield (with margin for spawns)', () => {
    for (const map of MAPS) {
      if (map.type !== 'fixed') continue;
      for (const path of map.paths) {
        for (const p of path) {
          // allow off-screen spawn/exit margins
          expect(p.x).toBeGreaterThanOrEqual(-64);
          expect(p.x).toBeLessThanOrEqual(1344);
          expect(p.y).toBeGreaterThanOrEqual(0);
          expect(p.y).toBeLessThanOrEqual(720);
        }
      }
    }
  });

  it('skill tree requirements and minStars are consistent', () => {
    for (const node of SKILL_NODES) {
      for (const req of node.requires ?? []) {
        expect(nodeById.has(req), `${node.id} requires ${req}`).toBe(true);
      }
      if (node.minStars !== undefined) expect(node.minStars).toBeGreaterThan(0);
    }
    expect(SKILL_NODES.length).toBeGreaterThanOrEqual(12);
  });

  it('tree-unlocked spells point at real nodes; story spells have none', () => {
    for (const spell of SPELLS) {
      if (spell.unlock === 'tree') {
        expect(spell.unlockNode, spell.id).toBeDefined();
        expect(nodeById.has(spell.unlockNode!)).toBe(true);
      } else {
        expect(spell.unlockNode).toBeUndefined();
      }
    }
    expect(SPELLS.some((s) => s.id === 'artillery')).toBe(true);
  });

  it('perk effects are non-empty and sane', () => {
    for (const perk of PERKS) {
      expect(Object.keys(perk.effect).length).toBeGreaterThan(0);
      if (perk.effect.damageMult !== undefined) expect(perk.effect.damageMult).toBeGreaterThan(1);
      if (perk.effect.goldPerSec !== undefined) expect(perk.effect.goldPerSec).toBeGreaterThan(0);
    }
  });

  it('codex ids unique and categories valid', () => {
    expect(new Set(CODEX.map((c) => c.id)).size).toBe(CODEX.length);
    const valid = new Set(['tower', 'enemy', 'spell', 'character', 'lore']);
    for (const c of CODEX) expect(valid.has(c.category), c.id).toBe(true);
  });

  it('story beats resolve and are non-empty', () => {
    const whistle = beatsFor('whistleworks');
    expect(whistle.length).toBeGreaterThanOrEqual(2);
    for (const beat of whistle) {
      expect(beat.lines.length).toBeGreaterThan(0);
      for (const line of beat.lines) {
        expect(line.speaker.length).toBeGreaterThan(0);
        expect(line.text.length).toBeGreaterThan(0);
      }
    }
    expect(beatsFor(undefined)).toEqual([]);
    expect(beatsFor('no-such-key')).toEqual([]);
  });

  it('every tower/enemy/spell has a codex entry hook naming it', () => {
    // Codex titles should cover towers and spells so unlock mapping works.
    const titles = new Set(CODEX.map((c) => c.title.toLowerCase()));
    for (const t of TOWERS) expect(titles.has(t.name.toLowerCase()), t.id).toBe(true);
    for (const s of SPELLS) expect(titles.has(s.name.toLowerCase()), s.id).toBe(true);
    for (const e of ENEMIES) expect(titles.has(e.name.toLowerCase()), e.id).toBe(true);
  });
});

describe('story data', () => {
  it('every map with a storyKey resolves to beats', () => {
    for (const map of MAPS) {
      const beats = beatsFor(map.storyKey);
      expect(beats.length, map.id).toBeGreaterThanOrEqual(1);
      for (const beat of beats) {
        expect(beat.lines.length).toBeGreaterThan(0);
      }
    }
  });

  it('beatById finds every beat', () => {
    for (const beats of Object.values(beatsFor('whistleworks').concat(beatsFor('foundry')))) {
      expect(beatById(beats.id)?.id).toBe(beats.id);
    }
  });

  it('every dialogue speaker maps to a codex entry', () => {
    const codexIds = new Set(CODEX.map((c) => c.id));
    for (const beats of Object.values(STORY)) {
      for (const beat of beats) {
        for (const line of beat.lines) {
          const entryId = codexIdForSpeaker(line.speaker);
          expect(entryId, line.speaker).toBeDefined();
          expect(codexIds.has(entryId!)).toBe(true);
        }
      }
    }
  });
});
