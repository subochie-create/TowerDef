import Phaser from 'phaser';
import { audio, MUSIC_KEYS, SFX_KEYS } from '../core/AudioManager';
import { CODEX, ENEMIES, MAPS, SPELLS, TOWERS } from '../data';
import { DIFFICULTIES } from '../core/Difficulty';
import { GAME_W, GAME_H } from '../core/types';
import { GROUND_KEYS, MAP_TILES, PORTRAIT_KEYS } from '../art/config';
import {
  generateEnemyTextures,
  generateLightTextures,
  generatePrimitiveTextures,
  generateTowerTextures,
} from '../art/procedural';

/**
 * Generates the full procedural texture set (towers, enemies, lights) plus
 * loads the painted art packs and sfx.
 *
 * The generators live in src/art/procedural.ts so the headless visual
 * harness can produce the identical fallback set; see that file for the
 * grayscale-tint contract.
 */
export class PreloadScene extends Phaser.Scene {
  constructor() {
    super('PreloadScene');
  }

  create(): void {
    generateTowerTextures(this);
    generateEnemyTextures(this);
    generateLightTextures(this);
    generatePrimitiveTextures(this);

    // greybox sfx (scripts/gen-audio.mjs) + looping music (scripts/gen-music.mjs)
    for (const key of SFX_KEYS) {
      this.load.audio(key, `assets/audio/${key}.wav`);
    }
    for (const key of MUSIC_KEYS) {
      this.load.audio(key, `assets/audio/${key}.wav`);
    }
    // Kenney CC0 ground tiles (fallback) + generated Brasshold art packs
    // (public/assets/art/, see docs/CREDITS.md and docs/history/ART_PROMPTS.md)
    for (const key of GROUND_KEYS) {
      this.load.image(key, `assets/art/${key}.png`);
    }
    for (const def of TOWERS) {
      for (let tier = 0; tier <= 2; tier++) {
        const key = `tower-${def.id}-t${tier}`;
        this.load.image(key, `assets/art/tower_${def.id}_t${tier}.png`);
      }
      // overhaul §19 component sheets (foundation/body/barrel) and tier
      // overlay sheets (tier-2/tier-3); loaded as spritesheets, consumed via
      // frame indices in Tower.ts
      this.load.spritesheet(`towercomp_${def.id}`, `assets/art/towercomp_${def.id}.png`, {
        frameWidth: 170,
        frameHeight: 170,
      });
      this.load.spritesheet(`upg_${def.id}`, `assets/art/upg_${def.id}.png`, {
        frameWidth: 256,
        frameHeight: 256,
      });
    }
    // mechanical gates + environment props (ART_PROMPTS §19.4/§19.5);
    // consumers swap over their procedural versions via exists() gates
    this.load.image('gate_entry', 'assets/art/gate_entry.png');
    this.load.image('gate_exit', 'assets/art/gate_exit.png');
    for (const p of ['fan', 'valves', 'beacon']) {
      this.load.image(`prop_${p}`, `assets/art/prop_${p}.png`);
    }
    for (const def of ENEMIES) {
      // every enemy (bosses included) has its own generated sprite now; the
      // old artId reskin fallbacks are retired
      this.load.image(`unit-${def.id}`, `assets/art/enemy_${def.id}.png`);
    }
    for (const def of SPELLS) {
      this.load.image(`spell_${def.id}`, `assets/art/spell_${def.id}.png`);
    }
    for (let act = 1; act <= 5; act++) {
      this.load.image(`keyart_act${act}`, `assets/art/keyart_act${act}.png`);
      this.load.image(`outro_act${act}`, `assets/art/outro_act${act}.png`);
    }
    for (const entry of CODEX) {
      // lore plates live behind the codex's lore entries (dash → underscore)
      if (entry.category === 'lore') {
        const slug = entry.id.slice('lore-'.length);
        this.load.image(`lore_${slug}`, `assets/art/lore_${slug}.png`);
      }
    }
    for (const map of MAPS) {
      this.load.image(`thumb_${map.id}`, `assets/art/thumb_${map.id}.png`);
    }
    this.load.image('ui_trophy', 'assets/art/ui_trophy.png');
    this.load.image('ui_dialogue', 'assets/art/ui_dialogue.png');
    this.load.image('ui_hud', 'assets/art/ui_hud.png');
    // composition pack (ART_PROMPTS §18): decals + landmark sheets; the
    // painted versions swap in over the procedural props via exists()
    for (const t of ['oil', 'soot', 'rust', 'grease', 'scrape', 'coolant']) {
      this.load.image(`decal_${t}`, `assets/art/decal_${t}.png`);
    }
    for (const k of ['tank', 'crane', 'pipes', 'hopper', 'gears', 'vents']) {
      this.load.image(`landmark_${k}`, `assets/art/landmark_${k}.png`);
    }
    // UI kit sheets (ART_PROMPTS §9): panel 9-slice, gauge face, portrait
    // frame, skill-tree gear node states
    this.load.image('ui_panel', 'assets/art/ui_panel.png');
    for (const s of ['base', 'hover', 'pressed', 'disabled']) {
      this.load.image(`ui_button_${s}`, `assets/art/ui_button_${s}.png`);
    }
    this.load.image('ui_gauge', 'assets/art/ui_gauge.png');
    this.load.image('ui_portrait_frame', 'assets/art/ui_portrait_frame.png');
    for (const s of ['owned', 'buyable', 'locked']) {
      this.load.image(`ui_gear_${s}`, `assets/art/ui_gear_${s}.png`);
    }
    // optional FX: painted spawn-portal ring (steam/scorch/explosion stay
    // procedural — the procedural versions read well and the explosion sheet
    // is an abstract substitute, not a literal blast)
    this.load.image('fx_spawn_portal', 'assets/art/fx_spawn_portal.png');
    // the ui_hud dial-band crop ('ui_hud_strip') is derived lazily in the
    // Hud constructor — the loader-event derivation never ran in browsers
    for (const id of Object.keys(DIFFICULTIES)) {
      this.load.image(`ui_difficulty_${id}`, `assets/art/ui_difficulty_${id}.png`);
    }
    for (const key of Object.values(MAP_TILES)) {
      this.load.image(key, `assets/art/${key}.png`);
    }
    for (const key of Object.values(PORTRAIT_KEYS)) {
      this.load.image(key, `assets/art/${key}.png`);
    }
    // main-menu key art (full-bleed background; see MainMenuScene)
    this.load.image('menu_keyart', 'assets/art/menu_keyart.png');
    // loading progress (review R18): ~170 asset files used to load with no
    // indicator — a dead black screen on slow connections (the boot watchdog
    // in main.ts covers the pathological stall case after 10 s)
    const progress = this.add
      .text(GAME_W / 2, GAME_H / 2, 'Loading… 0%', {
        fontFamily: 'monospace',
        fontSize: '20px',
        color: '#8292b0',
      })
      .setOrigin(0.5)
      .setDepth(10);
    this.load.on(Phaser.Loader.Events.PROGRESS, (p: number) => {
      progress.setText(`Loading… ${Math.round(p * 100)}%`);
    });
    this.load.once(Phaser.Loader.Events.COMPLETE, () => {
      progress.destroy();
      audio.init(this.sound, [...SFX_KEYS], [...MUSIC_KEYS]);
      this.scene.start('MainMenuScene');
    });
    this.load.start();
  }
}
