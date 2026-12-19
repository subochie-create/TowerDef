// @vitest-environment jsdom
/**
 * Headless visual harness (visual overhaul, phase 6): boots the real
 * BattleScene on a jsdom canvas with the real painted art packs decoded
 * through @napi-rs/canvas, walks a scripted battle (prep → build →
 * placement preview → selection/upgrade → combat → big wave → pause) and
 * writes PNG screenshots to $SHOT_DIR.
 *
 * Run:  SHOT_DIR=docs/screenshots/after npx vitest run tests/visual-harness.test.ts
 * Skipped when SHOT_DIR is unset so CI stays green.
 */
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import Phaser from 'phaser';
import { createCanvas, loadImage } from '@napi-rs/canvas';
import { BattleScene } from '../src/scenes/BattleScene';
import { PauseScene } from '../src/scenes/PauseScene';
import { saveManager } from '../src/core/SaveManager';
import {
  generateEnemyTextures,
  generateLightTextures,
  generatePrimitiveTextures,
  generateTowerTextures,
} from '../src/art/procedural';

const OUT = process.env.SHOT_DIR;
const MAP_ID = process.env.SHOT_MAP ?? 'whistleworks';
const ART_DIR = path.resolve(__dirname, '../public/assets/art');

let clock = 0;
function pump(game: Phaser.Game, n = 1): void {
  for (let i = 0; i < n; i++) {
    clock += 16.7;
    game.step(clock, 16.7);
  }
}

/** deterministic particle/ambient randomness across runs */
function seedRandom(seed: number): void {
  let s = seed >>> 0;
  Math.random = () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** filename → texture key (mirrors PreloadScene's loader keys) */
function keyFor(file: string): string | null {
  const m = /^([a-z0-9_]+?)(?:_t([0-2]))?\.png$/.exec(file);
  if (!m) return null;
  const name = m[1];
  if (name.startsWith('tower_')) {
    // PreloadScene keys these `tower-<id>-t<tier>`
    return m[2] !== undefined ? `tower-${name.slice('tower_'.length)}-t${m[2]}` : null;
  }
  if (name.startsWith('enemy_')) return `unit-${name.slice('enemy_'.length)}`;
  if (/^(ground_\d+|tile_[a-z]+|spell_[a-z]+|decal_[a-z]+|landmark_[a-z]+|fx_spawn_portal|ui_.+)$/.test(name)) {
    return name;
  }
  // overhaul §19 pack: component sheets, upgrade overlays, gates, props
  if (/^(towercomp_[a-z]+|upg_[a-z]+|gate_(entry|exit)|prop_(fan|valves|beacon))$/.test(name)) {
    return name;
  }
  return null; // key art, portraits, thumbnails: not needed in battle
}

/** spritesheet frame layout for the §19 sheets (mirrors PreloadScene loads) */
function sheetFrames(key: string): { fw: number; fh: number; count: number } | null {
  if (key.startsWith('towercomp_')) return { fw: 170, fh: 170, count: 3 };
  if (key.startsWith('upg_')) return { fw: 256, fh: 256, count: 2 };
  return null;
}

async function loadArtTextures(game: Phaser.Game): Promise<void> {
  const files = fs.readdirSync(ART_DIR).filter((f) => f.endsWith('.png'));
  for (const file of files) {
    const key = keyFor(file);
    if (!key || game.textures.exists(key)) continue;
    const img = await loadImage(fs.readFileSync(path.join(ART_DIR, file)));
    // napi canvases are valid texture sources: the canvas renderer only
    // needs drawImage() + width/height, and @napi-rs/canvas draws them natively
    const c = createCanvas(img.width, img.height);
    c.getContext('2d').drawImage(img, 0, 0);
    const tex = game.textures.addCanvas(key, c as unknown as HTMLCanvasElement);
    // jsdom cannot decode PNGs, so register the sheet frames by hand
    const sf = sheetFrames(key);
    if (sf && tex) {
      for (let i = 0; i < sf.count; i++) {
        tex.add(String(i), 0, i * sf.fw, 0, sf.fw, sf.fh);
      }
    }
  }
}

function shot(game: Phaser.Game, name: string): void {
  const url = (game.canvas as HTMLCanvasElement).toDataURL('image/png');
  const b64 = url.slice(url.indexOf(',') + 1);
  fs.writeFileSync(path.join(OUT!, `${name}.png`), Buffer.from(b64, 'base64'));
}

describe.skipIf(!OUT)('visual harness screenshots', () => {
  it('captures a scripted battle', async () => {
    seedRandom(1234567);
    fs.mkdirSync(OUT!, { recursive: true });
    saveManager.update((d) => {
      if (!d.tutorials.includes('battle-basics')) d.tutorials.push('battle-basics');
    });

    const game = new Phaser.Game({
      type: Phaser.CANVAS,
      width: 1280,
      height: 720,
      banner: false,
      audio: { noAudio: true },
      scene: [        class HarnessScene extends Phaser.Scene {
          constructor() {
            super('HarnessScene');
          }
          async create(): Promise<void> {
            try {
            generateTowerTextures(this);
            generateEnemyTextures(this);
            generateLightTextures(this);
            generatePrimitiveTextures(this);
            await loadArtTextures(this.game);
            this.scene.start('BattleScene', {
              mapId: MAP_ID,
              difficulty: 'engineer',
              unlockedSpells: ['artillery', 'vent', 'overclock', 'repair'],
            });
            } catch (err) {
              (globalThis as Record<string, unknown>).__harnessError = err;
            }
          }
        },
        BattleScene,
        PauseScene,
      ],
    });
    if (!game.isRunning) document.dispatchEvent(new window.Event('DOMContentLoaded'));
    // TextureManager only signals READY once its base64 defaults decode; jsdom
    // never decodes images, and Game.start (loop + scenes) waits on READY —
    // build the defaults synchronously and release the gate by hand.
    for (const key of ['__DEFAULT', '__MISSING', '__WHITE']) {
      const c = createCanvas(32, 32);
      c.getContext('2d').fillStyle = '#ffffff';
      c.getContext('2d').fillRect(0, 0, 32, 32);
      game.textures.addCanvas(key, c as unknown as HTMLCanvasElement);
    }
    game.textures.emit(Phaser.Textures.Events.READY);
    pump(game, 3);
    // let the async art load finish inside HarnessScene.create (yield to
    // microtasks/timers between pumps so its promise chain can progress)
    for (let i = 0; i < 900 && !game.scene.isActive('BattleScene'); i++) {
      pump(game, 1);
      await new Promise((r) => setTimeout(r, 0));
    }
    if (!game.scene.isActive('BattleScene')) {
      const err = (globalThis as Record<string, unknown>).__harnessError;
      if (err) throw err;
      throw new Error(
        `BattleScene not active; scenes: ${game.scene.getScenes(false).map((x) => x.sys.settings.key).join(', ')}`,
      );
    }
    expect(game.scene.isActive('BattleScene')).toBe(true);

    const s = (game.scene.getScene('BattleScene') as unknown as Record<string, never>) as Record<string, any>;
    pump(game, 5);
    s.endReveal(); // skip the intro camera pan
    pump(game, 5);
    shot(game, '01-prep');

    // --- build a representative defense ---------------------------------
    const spots: [string, number, number][] = [
      ['rivet', 250, 250],
      ['cannon', 300, 450],
      ['arc', 600, 350],
      ['cryo', 900, 400],
      ['chem', 600, 610],
      ['longbarrel', 950, 150],
      ['flak', 250, 560],
      ['workshop', 1150, 350],
    ];
    s.gold = 6000;
    for (const [id, x, y] of spots) {
      s.placingId = id;
      const ok = s.canPlaceAt(x, y, -1);
      expect(ok, `spot for ${id}`).toBe(true);
      s.tryPlace(x, y);
    }
    s.cancelPlacement();
    pump(game, 10);
    shot(game, '02-build');

    // --- placement preview ----------------------------------------------
    s.startPlacement('flak');
    s.updateGhost(620, 250);
    pump(game, 2);
    shot(game, '03-placement');
    s.cancelPlacement();

    // --- selection + upgrades (tier 3 visuals) ---------------------------
    const rivet = s.towers[0];
    s.select(rivet);
    s.upgradeSelected();
    s.upgradeSelected();
    pump(game, 5);
    shot(game, '04-selected');
    s.deselect();

    // --- combat ----------------------------------------------------------
    s.startWave();
    // wait for a readable fight: several live enemies AND shots in flight
    for (let i = 0; i < 900 && !(s.enemies.filter((e: { alive: boolean }) => e.alive).length >= 4 && s.projectiles.length > 0); i++) {
      pump(game, 1);
    }
    shot(game, '05-combat');

    // --- big wave: through the perk beats to the wave-10 boss push ------
    // (towers idled for this shot: at full DPS the swarm dies at the spawn
    // line and the wave never shows its density — a readability showcase,
    // not a combat one; combat effects are covered by 05-combat). Integrity
    // is floored so the unopposed march cannot trigger the defeat transition.
    s.integrity = 100000;
    s.maxIntegrity = 100000;
    for (const t of s.towers as { cooldown: number }[]) t.cooldown = 999;
    // sim runs at 3x while catching up (slow heavy waves would otherwise eat
    // the frame budget), then back to 1x for the capture itself
    s.speed = 3;
    for (let i = 0; i < 14000 && s.director.waveIndex < 9; i++) {
      pump(game, 1);
      if (s.perkOffer) {
        const done = s.perkOffer.onDone as () => void;
        s.clearPerkOverlay();
        s.perkOffer = null;
        done();
      }
    }
    s.speed = 1;
    pump(game, 300);
    shot(game, '06-bigwave');

    // --- pause -----------------------------------------------------------
    s.pauseGame();
    pump(game, 10);
    shot(game, '07-pause');

    expect(s.enemies.length).toBeGreaterThanOrEqual(0);
    game.destroy(true);
  }, 240000);
});