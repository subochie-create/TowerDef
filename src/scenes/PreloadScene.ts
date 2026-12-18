import Phaser from 'phaser';
import { audio, MUSIC_KEYS, SFX_KEYS } from '../core/AudioManager';
import { CODEX, ENEMIES, MAPS, SPELLS, TOWERS } from '../data';
import { DIFFICULTIES } from '../core/Difficulty';
import { GROUND_KEYS, MAP_TILES, PORTRAIT_KEYS } from '../art/config';

/**
 * Generates the full procedural texture set (towers, enemies) plus sfx.
 *
 * IMPORTANT: all shapes are drawn in GRAYSCALE — entities tint sprites with
 * their def color at runtime (and blend status colors on top), so white areas
 * become the entity color and gray areas become shaded variants.
 *
 * Art direction: chunky brass-and-steel silhouettes — greybox that reads as
 * "steampunk-ish" until real packs land (Phase 6b).
 */
export class PreloadScene extends Phaser.Scene {
  constructor() {
    super('PreloadScene');
  }

  create(): void {
    this.generateTowerTextures();
    this.generateEnemyTextures();
    this.generateLightTextures();

    // greybox sfx (scripts/gen-audio.mjs) + looping music (scripts/gen-music.mjs)
    for (const key of SFX_KEYS) {
      this.load.audio(key, `assets/audio/${key}.wav`);
    }
    for (const key of MUSIC_KEYS) {
      this.load.audio(key, `assets/audio/${key}.wav`);
    }
    // Kenney CC0 ground tiles (fallback) + generated Brasshold art packs
    // (public/assets/art/, see docs/CREDITS.md and docs/ART_PROMPTS.md)
    for (const key of GROUND_KEYS) {
      this.load.image(key, `assets/art/${key}.png`);
    }
    for (const def of TOWERS) {
      for (let tier = 0; tier <= 2; tier++) {
        const key = `tower-${def.id}-t${tier}`;
        this.load.image(key, `assets/art/tower_${def.id}_t${tier}.png`);
      }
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
    this.load.image('ui_gauge', 'assets/art/ui_gauge.png');
    this.load.image('ui_portrait_frame', 'assets/art/ui_portrait_frame.png');
    for (const s of ['owned', 'buyable', 'locked']) {
      this.load.image(`ui_gear_${s}`, `assets/art/ui_gear_${s}.png`);
    }
    // optional FX: painted spawn-portal ring (steam/scorch/explosion stay
    // procedural — the procedural versions read well and the explosion sheet
    // is an abstract substitute, not a literal blast)
    this.load.image('fx_spawn_portal', 'assets/art/fx_spawn_portal.png');
    // derived frame: the skin cropped to its dial band (drops the outer
    // border rows, keeps ring margin) so it scales to the exact HUD bar
    // height with dial faces wide enough to carry ink numerals
    this.load.once('complete', () => {
      this.textures.get('ui_hud').add('ui_hud_strip', 0, 0, 60, 960, 200);
    });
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
    this.load.once(Phaser.Loader.Events.COMPLETE, () => {
      audio.init(this.sound, [...SFX_KEYS], [...MUSIC_KEYS]);
      this.scene.start('MainMenuScene');
    });
    this.load.start();
  }

  // ------------------------------------------------------------- towers

  private generateTowerTextures(): void {
    const SIZE = 40;
    const C = SIZE / 2;
    const STEEL = 0x9aa4b8; // plate (tints to a shaded variant of tower color)
    const EDGE = 0x6a7488;
    const RIVET = 0xd0d6e0;
    const BODY = 0xffffff; // tints to exact def color
    const DARK = 0x39415a;

    // Three variants per tower: muzzles point right (rotation 0 = aimAt),
    // tier 1 adds side armor, tier 2 adds a glowing core + muzzle flare.
    for (const def of TOWERS) {
      for (let tier = 0; tier <= 2; tier++) {
        const g = this.make.graphics({ x: 0, y: 0 }, false);

        // base plate
        g.fillStyle(STEEL, 1);
        g.fillRoundedRect(3, 3, SIZE - 6, SIZE - 6, 5);
        g.lineStyle(2, EDGE, 1);
        g.strokeRoundedRect(3, 3, SIZE - 6, SIZE - 6, 5);
        g.fillStyle(RIVET, 1);
        for (const [rx, ry] of [
          [8, 8],
          [SIZE - 8, 8],
          [8, SIZE - 8],
          [SIZE - 8, SIZE - 8],
        ]) {
          g.fillCircle(rx, ry, 1.6);
        }

        // tier 1: side armor plates + rear treads
        if (tier >= 1) {
          g.fillStyle(EDGE, 1);
          g.fillRect(5, C - 14, 9, 5);
          g.fillRect(5, C + 9, 9, 5);
          g.fillStyle(DARK, 1);
          g.fillRect(4, C - 6, 4, 12);
          g.fillStyle(RIVET, 1);
          g.fillCircle(9.5, C - 11.5, 1.2);
          g.fillCircle(9.5, C + 11.5, 1.2);
        }

        // type silhouette
        switch (def.id) {
          case 'rivet':
            g.fillStyle(BODY, 1).fillCircle(C - 2, C, 7);
            g.fillStyle(DARK, 1).fillRect(C + 2, C - 2.5, 12, 5);
            g.fillStyle(RIVET, 1).fillRect(C + 12, C - 3.5, 3, 7);
            break;
          case 'cannon':
            g.fillStyle(BODY, 1).fillCircle(C - 3, C, 9);
            g.fillStyle(DARK, 1).fillRect(C + 2, C - 3.5, 14, 7);
            g.fillStyle(STEEL, 1).fillRect(C + 4, C - 5.5, 8, 2); // piston
            g.fillStyle(RIVET, 1).fillRect(C + 14, C - 4.5, 3, 9); // muzzle brake
            break;
          case 'arc':
            g.fillStyle(BODY, 1).fillCircle(C, C, 6);
            g.lineStyle(2, 0xffffff, 0.85).strokeCircle(C, C, 9);
            g.lineStyle(1.5, 0xffffff, 0.6).strokeCircle(C, C, 12);
            g.lineStyle(2, DARK, 0.9);
            for (const dy of [-4, 0, 4]) g.lineBetween(C + 6, C + dy, C + 13, C + dy);
            g.fillStyle(0xffffff, 1).fillCircle(C + 1, 6, 2.5); // top spark
            break;
          case 'cryo':
            g.fillStyle(BODY, 1).fillCircle(C - 3, C, 8);
            g.lineStyle(2, DARK, 0.9);
            for (const dy of [-4, 0, 4]) g.lineBetween(C - 8, C + dy, C + 2, C + dy);
            g.fillStyle(BODY, 1).fillTriangle(C + 4, C - 4, C + 4, C + 4, C + 15, C); // frost tip
            g.fillStyle(STEEL, 1).fillCircle(C - 9, C - 7, 3); // tank
            break;
          case 'chem':
            g.fillStyle(BODY, 1).fillCircle(C - 1, C + 2, 8);
            g.fillStyle(0xffffff, 0.9).fillCircle(C - 1, C - 9, 4); // flask bubble
            g.fillStyle(DARK, 1).fillRect(C + 5, C, 10, 4); // nozzle
            g.fillStyle(BODY, 1).fillCircle(C + 16, C + 5, 1.8); // drip
            break;
          case 'longbarrel':
            g.fillStyle(BODY, 1).fillCircle(C - 5, C, 6);
            g.fillStyle(RIVET, 1).fillRect(C - 2, C - 1.5, 19, 3); // long spike
            g.lineStyle(1.5, DARK, 0.9);
            g.lineBetween(C + 2, C - 1.5, C + 6, C - 6); // struts
            g.lineBetween(C + 2, C + 1.5, C + 6, C + 6);
            break;
          case 'flak':
            g.fillStyle(BODY, 1).fillCircle(C - 4, C + 2, 8);
            g.fillStyle(DARK, 1).fillRect(C - 2, C - 5, 13, 10); // fat tube
            g.lineStyle(2, BODY, 1).strokeCircle(C + 11, C, 4.5); // muzzle ring
            break;
          case 'workshop':
            g.lineStyle(3, BODY, 1).strokeCircle(C, C, 10);
            g.fillStyle(BODY, 1);
            for (let a = 0; a < 8; a++) {
              const ang = (a / 8) * Math.PI * 2;
              g.fillRect(C + Math.cos(ang) * 12 - 2, C + Math.sin(ang) * 12 - 2, 4, 4);
            }
            g.fillStyle(DARK, 1).fillCircle(C, C, 4);
            break;
          default:
            g.fillStyle(BODY, 1).fillCircle(C, C, 9);
        }

        // tier 2: glowing core + muzzle flare
        if (tier === 2) {
          g.fillStyle(BODY, 0.95).fillCircle(C, C, 3.5);
          g.lineStyle(1.5, 0xffffff, 0.8).strokeCircle(C, C, 6);
          g.fillStyle(BODY, 0.9).fillTriangle(SIZE - 6, C - 3, SIZE - 6, C + 3, SIZE - 1, C);
        }

        g.generateTexture(`towerproc-${def.id}-t${tier}`, SIZE, SIZE);
        g.destroy();
      }
    }
  }

  // ------------------------------------------------------------- lights

  /** Soft radial light sprites for the darkness-mask pass (canvas gradients). */
  private generateLightTextures(): void {
    const sizes: [string, number][] = [
      ['light_s', 64],
      ['light_m', 128],
      ['light_l', 256],
    ];
    for (const [key, size] of sizes) {
      if (this.textures.exists(key)) continue;
      const ct = this.textures.createCanvas(key, size, size);
      if (!ct) continue;
      const ctx = ct.context;
      const grad = ctx.createRadialGradient(
        size / 2, size / 2, 0,
        size / 2, size / 2, size / 2,
      );
      // long, gradual tail: a steep falloff made the darkness-mask holes
      // read as flat discs ("smudges") over the graded ground
      grad.addColorStop(0, 'rgba(255,255,255,1)');
      grad.addColorStop(0.35, 'rgba(255,255,255,0.8)');
      grad.addColorStop(0.7, 'rgba(255,255,255,0.35)');
      grad.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, size, size);
      ct.refresh();
    }

    // macro ground patches: big soft tint blobs break tile repetition at
    // zone scale (tinted per use in the framing pass)
    if (!this.textures.exists('patch_soft')) {
      const size = 128;
      const ct = this.textures.createCanvas('patch_soft', size, size);
      if (ct) {
        const ctx = ct.context;
        const grad = ctx.createRadialGradient(
          size / 2, size / 2, 0,
          size / 2, size / 2, size / 2,
        );
        grad.addColorStop(0, 'rgba(255,255,255,0.9)');
        grad.addColorStop(0.6, 'rgba(255,255,255,0.45)');
        grad.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, size, size);
        ct.refresh();
      }
    }

    // edge vignette: transparent centre, darkened rim — focuses the eye on
    // the play area instead of letting the field bleed into the chrome
    if (!this.textures.exists('vignette')) {
      const size = 256;
      const ct = this.textures.createCanvas('vignette', size, size);
      if (ct) {
        const ctx = ct.context;
        const grad = ctx.createRadialGradient(
          size / 2, size / 2, 0,
          size / 2, size / 2, size / 2,
        );
        grad.addColorStop(0, 'rgba(8,10,16,0)');
        grad.addColorStop(0.62, 'rgba(8,10,16,0)');
        grad.addColorStop(0.85, 'rgba(8,10,16,0.28)');
        grad.addColorStop(1, 'rgba(8,10,16,0.55)');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, size, size);
        ct.refresh();
      }
    }

    // contact shadow: soft black blob that seats sprites on busy tiles
    // (figure-ground). Smooth alpha; never quantized.
    if (!this.textures.exists('shadow_soft')) {
      const size = 64;
      const ct = this.textures.createCanvas('shadow_soft', size, size);
      if (ct) {
        const ctx = ct.context;
        const grad = ctx.createRadialGradient(
          size / 2, size / 2, 0,
          size / 2, size / 2, size / 2,
        );
        grad.addColorStop(0, 'rgba(0,0,0,0.9)');
        grad.addColorStop(0.55, 'rgba(0,0,0,0.45)');
        grad.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, size, size);
        ct.refresh();
      }
    }
  }

  // ------------------------------------------------------------- enemies

  private generateEnemyTextures(): void {
    const SIZE = 32;
    const C = SIZE / 2;
    const BODY = 0xffffff; // tints to exact enemy color
    const DARK = 0x39415a; // eyes/panels stay dark after tinting
    const ACCENT = 0xb8c0d0; // lighter accents (rings, spars)

    for (const def of ENEMIES) {
      const g = this.make.graphics({ x: 0, y: 0 }, false);

      switch (def.id) {
        case 'hound':
        case 'raven': {
          // right-pointing dart
          g.fillStyle(BODY, 1);
          g.fillTriangle(SIZE - 3, C, 4, 4, 4, SIZE - 4);
          g.fillStyle(DARK, 1).fillCircle(SIZE - 9, C, 2);
          break;
        }
        case 'ironclad':
        case 'brute':
        case 'dredger':
        case 'colossus': {
          // armored plate
          const s = def.id === 'colossus' ? 24 : def.id === 'brute' ? 20 : 18;
          g.fillStyle(BODY, 1).fillRect(C - s / 2, C - s / 2, s, s);
          g.lineStyle(2, DARK, 1).strokeRect(C - s / 2, C - s / 2, s, s);
          g.fillStyle(DARK, 1);
          g.fillCircle(C - s / 4, C - s / 4, 1.8);
          g.fillCircle(C + s / 4, C + s / 4, 1.8);
          if (def.id === 'colossus') {
            g.lineStyle(2, ACCENT, 0.9).strokeCircle(C, C, 14);
          }
          break;
        }
        case 'skiff':
        case 'leviathan':
        case 'chronarch': {
          // winged diamond (air)
          g.fillStyle(BODY, 1);
          g.beginPath();
          g.moveTo(C, 3);
          g.lineTo(SIZE - 3, C);
          g.lineTo(C, SIZE - 3);
          g.lineTo(3, C);
          g.closePath();
          g.fillPath();
          g.lineStyle(2, DARK, 0.7);
          g.lineBetween(3, C, SIZE - 3, C); // wing spar
          if (def.id === 'leviathan') {
            g.fillStyle(DARK, 1).fillRect(C - 6, SIZE - 9, 12, 5); // gondola
          }
          break;
        }
        case 'gearling': {
          g.fillStyle(BODY, 1).fillCircle(C, C, 7);
          for (let a = 0; a < 6; a++) {
            const ang = (a / 6) * Math.PI * 2;
            g.fillRect(C + Math.cos(ang) * 9 - 1.5, C + Math.sin(ang) * 9 - 1.5, 3, 3);
          }
          break;
        }
        case 'foreman':
        case 'warden':
        case 'cogsworth': {
          // boss-ish round chassis with ring
          g.fillStyle(BODY, 1).fillCircle(C, C, 11);
          g.lineStyle(2, ACCENT, 0.9).strokeCircle(C, C, 13);
          g.fillStyle(DARK, 1).fillCircle(C + 3, C - 3, 3); // eye/monocle
          if (def.id === 'cogsworth') {
            g.lineStyle(2, DARK, 0.8);
            g.lineBetween(C - 8, C - 8, C + 8, C + 8); // duel scars
          }
          break;
        }
        default: {
          // sapper & friends: round with a single eye
          g.fillStyle(BODY, 1).fillCircle(C, C, 10);
          g.fillStyle(DARK, 1).fillCircle(C + 3, C - 2, 2.6);
        }
      }

      g.generateTexture(`enemy-${def.id}`, SIZE, SIZE);
      g.destroy();
    }
  }
}
