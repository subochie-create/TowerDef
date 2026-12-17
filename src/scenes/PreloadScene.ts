import Phaser from 'phaser';
import { audio, MUSIC_KEYS, SFX_KEYS } from '../core/AudioManager';
import { ENEMIES, TOWERS } from '../data';
import { GROUND_KEYS } from '../art/config';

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

    // greybox sfx (scripts/gen-audio.mjs) + looping music (scripts/gen-music.mjs)
    for (const key of SFX_KEYS) {
      this.load.audio(key, `assets/audio/${key}.wav`);
    }
    for (const key of MUSIC_KEYS) {
      this.load.audio(key, `assets/audio/${key}.wav`);
    }
    // Kenney CC0 art packs (public/assets/art/, see docs/CREDITS.md)
    for (const key of GROUND_KEYS) {
      this.load.image(key, `assets/art/${key}.png`);
    }
    for (const key of ['robot_blue', 'robot_green', 'robot_red', 'robot_yellow']) {
      this.load.image(key, `assets/art/${key}.png`);
    }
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

    for (const def of TOWERS) {
      const g = this.make.graphics({ x: 0, y: 0 }, false);

      // base plate
      g.fillStyle(STEEL, 1);
      g.fillRoundedRect(3, 3, SIZE - 6, SIZE - 6, 5);
      g.lineStyle(2, EDGE, 1);
      g.strokeRoundedRect(3, 3, SIZE - 6, SIZE - 6, 5);
      // corner rivets
      g.fillStyle(RIVET, 1);
      for (const [rx, ry] of [
        [8, 8],
        [SIZE - 8, 8],
        [8, SIZE - 8],
        [SIZE - 8, SIZE - 8],
      ]) {
        g.fillCircle(rx, ry, 1.6);
      }

      switch (def.id) {
        case 'rivet':
          g.fillStyle(BODY, 1).fillCircle(C, C, 8);
          g.fillStyle(DARK, 1).fillRect(C + 4, C - 3, 12, 6);
          break;
        case 'cannon':
          g.fillStyle(BODY, 1).fillCircle(C, C, 10);
          g.fillStyle(DARK, 1).fillRect(C + 4, C - 4, 13, 8);
          g.fillStyle(STEEL, 1).fillCircle(C, C, 4);
          break;
        case 'arc':
          g.fillStyle(BODY, 1).fillCircle(C, C, 9);
          g.lineStyle(2, 0xffffff, 0.9).strokeCircle(C, C, 12);
          g.fillStyle(0xffffff, 1).fillCircle(C, 6, 3); // spark
          break;
        case 'cryo':
          g.fillStyle(BODY, 1).fillCircle(C, C, 9);
          g.lineStyle(2, DARK, 0.9);
          for (const dy of [-5, 0, 5]) g.lineBetween(C - 6, C + dy, C + 6, C + dy);
          break;
        case 'chem':
          g.fillStyle(BODY, 1).fillCircle(C, C + 2, 9);
          g.fillStyle(0xffffff, 0.85).fillCircle(C, C - 8, 4); // flask bubble
          g.fillStyle(DARK, 1).fillRect(C + 5, C - 2, 9, 4); // nozzle
          break;
        case 'longbarrel':
          g.fillStyle(BODY, 1).fillCircle(C - 2, C, 7);
          g.fillStyle(RIVET, 1).fillRect(C, C - 2, 17, 4); // long spike
          break;
        case 'flak':
          g.fillStyle(BODY, 1).fillCircle(C, C + 4, 8);
          g.fillStyle(DARK, 1).fillRect(C - 4, 4, 8, 16); // mortar tube
          g.fillStyle(BODY, 1).fillRect(C - 5, 2, 10, 4);
          break;
        case 'workshop':
          g.lineStyle(3, BODY, 1).strokeCircle(C, C, 10);
          g.fillStyle(BODY, 1);
          for (let a = 0; a < 8; a++) {
            // gear teeth
            const ang = (a / 8) * Math.PI * 2;
            g.fillRect(C + Math.cos(ang) * 12 - 2, C + Math.sin(ang) * 12 - 2, 4, 4);
          }
          g.fillStyle(DARK, 1).fillCircle(C, C, 4);
          break;
        default:
          g.fillStyle(BODY, 1).fillCircle(C, C, 9);
      }

      g.generateTexture(`tower-${def.id}`, SIZE, SIZE);
      g.destroy();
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
        case 'leviathan': {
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
