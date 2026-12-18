import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { CODEX, MAPS, SPELLS, STORY, TOWERS, codexIdForSpeaker } from '../src/data';

/**
 * Regression guard for review finding M1: every codex entry must have an
 * unlock source somewhere in the game, otherwise the `codex-master`
 * achievement ("The Whole Story") is unreachable. Sources:
 *  - enemy-*: emitted when an enemy spawns (BattleScene.spawnEnemy); derived
 *    here from the maps' wave groups so a enemy nobody fields fails the test
 *  - tower-*: emitted when a tower is placed; every TowerDef is placeable
 *  - spell-*: emitted when a spell is cast (all spells are obtainable)
 *  - char-*: emitted when a story speaker appears (DialogueScene)
 *  - lore-*: milestone emissions — first campaign win + bastion clear
 *    (ResultScene.applyProgress) and first boss kill (BattleScene) — listed
 *    explicitly below because they are progression milestones, not data-derived
 */
describe('codex reachability', () => {
  it('every codex entry has an unlock source', () => {
    const reachable = new Set<string>();

    for (const map of MAPS) {
      for (const wave of map.waves) {
        for (const group of wave.groups) reachable.add(`enemy-${group.enemy}`);
      }
    }
    for (const tower of TOWERS) reachable.add(`tower-${tower.id}`);
    for (const spell of SPELLS) reachable.add(`spell-${spell.id}`);
    for (const beats of Object.values(STORY)) {
      for (const beat of beats) {
        for (const line of beat.lines) {
          const id = codexIdForSpeaker(line.speaker);
          if (id) reachable.add(id);
        }
      }
    }
    // Milestone lore emissions (see BattleScene boss-kill + applyProgress)
    reachable.add('lore-brasshold');
    reachable.add('lore-engine');
    reachable.add('lore-bastion');

    const missing = CODEX.filter((c) => !reachable.has(c.id)).map((c) => c.id);
    expect(missing).toEqual([]);
  });

  it('lore emitters are wired into the scene sources', () => {
    // the reachable-set test above pins the DATA side; this pins the emit
    // side, so deleting an emitter (which silently re-locks codex-master)
    // fails here
    const result = readFileSync('src/scenes/ResultScene.ts', 'utf8');
    const battle = readFileSync('src/scenes/BattleScene.ts', 'utf8');
    expect(result).toContain("entryId: 'lore-brasshold'");
    expect(result).toContain("entryId: 'lore-bastion'");
    expect(battle).toContain("entryId: 'lore-engine'");
  });

  it('tower and character entries line up with their data lists', () => {
    const towerIds = new Set(TOWERS.map((t) => `tower-${t.id}`));
    for (const entry of CODEX.filter((c) => c.category === 'tower')) {
      expect(towerIds.has(entry.id)).toBe(true);
    }
    const charIds = new Set(CODEX.filter((c) => c.category === 'character').map((c) => c.id));
    for (const beats of Object.values(STORY)) {
      for (const beat of beats) {
        for (const line of beat.lines) {
          const id = codexIdForSpeaker(line.speaker);
          if (id) expect(charIds.has(id)).toBe(true);
        }
      }
    }
  });
});