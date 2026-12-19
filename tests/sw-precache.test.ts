import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { MUSIC_KEYS, SFX_KEYS } from '../src/core/AudioManager';
import { CODEX, ENEMIES, MAPS, SPELLS, TOWERS } from '../src/data';
import { GROUND_KEYS, MAP_TILES, PORTRAIT_KEYS } from '../src/art/config';
import { DIFFICULTIES } from '../src/core/Difficulty';

/**
 * Review finding m18: the service-worker precache list is stamped at build
 * time by scripts/write-version.mjs; if a new asset is added to
 * PreloadScene but misses the stamp, offline boot silently breaks. This
 * smoke test rebuilds the PreloadScene URL set from the same data sources
 * and asserts the stamped dist/sw.js covers all of it. Skipped when dist/
 * is absent (source-only checkouts).
 */
const DIST_SW = 'dist/sw.js';

describe.skipIf(!existsSync(DIST_SW))('service worker precache', () => {
  it('covers every URL PreloadScene loads', () => {
    const src = readFileSync(DIST_SW, 'utf8');
    const match = src.match(/const PRECACHE = (\[[\s\S]*?\]);/);
    expect(match, 'dist/sw.js is not stamped').toBeTruthy();
    const precache = new Set(
      (JSON.parse(match![1]) as string[]).map((p) => p.replace(/^\.\//, '')),
    );

    const expected = new Set<string>();
    for (const key of [...SFX_KEYS, ...MUSIC_KEYS]) expected.add(`assets/audio/${key}.wav`);
    for (const key of GROUND_KEYS) expected.add(`assets/art/${key}.png`);
    for (const def of TOWERS) {
      for (let tier = 0; tier <= 2; tier++) {
        expected.add(`assets/art/tower_${def.id}_t${tier}.png`);
      }
      // overhaul §19 component + overlay sheets
      expected.add(`assets/art/towercomp_${def.id}.png`);
      expected.add(`assets/art/upg_${def.id}.png`);
    }
    expected.add('assets/art/gate_entry.png');
    expected.add('assets/art/gate_exit.png');
    for (const p of ['fan', 'valves', 'beacon']) {
      expected.add(`assets/art/prop_${p}.png`);
    }
    for (const def of ENEMIES) {
      expected.add(`assets/art/enemy_${def.id}.png`);
    }
    for (const def of SPELLS) {
      expected.add(`assets/art/spell_${def.id}.png`);
    }
    for (let act = 1; act <= 5; act++) {
      expected.add(`assets/art/keyart_act${act}.png`);
      expected.add(`assets/art/outro_act${act}.png`);
    }
    for (const entry of CODEX.filter((c) => c.category === 'lore')) {
      expected.add(`assets/art/lore_${entry.id.slice('lore-'.length)}.png`);
    }
    for (const map of MAPS) {
      expected.add(`assets/art/thumb_${map.id}.png`);
    }
    expected.add('assets/art/ui_trophy.png');
    expected.add('assets/art/ui_dialogue.png');
    expected.add('assets/art/ui_hud.png');
    for (const t of ['oil', 'soot', 'rust', 'grease', 'scrape', 'coolant']) {
      expected.add(`assets/art/decal_${t}.png`);
    }
    for (const k of ['tank', 'crane', 'pipes', 'hopper', 'gears', 'vents']) {
      expected.add(`assets/art/landmark_${k}.png`);
    }
    expected.add('assets/art/ui_panel.png');
    for (const s of ['base', 'hover', 'pressed', 'disabled']) {
      expected.add(`assets/art/ui_button_${s}.png`);
    }
    expected.add('assets/art/ui_gauge.png');
    expected.add('assets/art/ui_portrait_frame.png');
    for (const s of ['owned', 'buyable', 'locked']) {
      expected.add(`assets/art/ui_gear_${s}.png`);
    }
    expected.add('assets/art/fx_spawn_portal.png');
    for (const id of Object.keys(DIFFICULTIES)) {
      expected.add(`assets/art/ui_difficulty_${id}.png`);
    }
    for (const key of Object.values(MAP_TILES)) expected.add(`assets/art/${key}.png`);
    for (const key of Object.values(PORTRAIT_KEYS)) expected.add(`assets/art/${key}.png`);
    expected.add('assets/art/menu_keyart.png');

    const missing = [...expected].filter((url) => !precache.has(url));
    expect(missing).toEqual([]);
  });

  it('never precaches version.json (the update check needs live fetches)', () => {
    const src = readFileSync(DIST_SW, 'utf8');
    expect(src).not.toContain('version.json"');
    expect(src).toContain("endsWith('/version.json')");
  });
});