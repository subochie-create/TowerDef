// @vitest-environment jsdom
/**
 * Scene-graph regression: the abandon-run chain (PauseScene confirm -> stop
 * BattleScene -> start MapSelectScene) used to freeze the game loop in the
 * browser. Boots the real scenes on a jsdom canvas (audio disabled), walks
 * the chain by pumping Game.step directly (jsdom has no running RAF loop),
 * and asserts scene states plus that a further pump of steps runs clean — a
 * thrown exception inside a scene step is exactly the "frozen canvas"
 * symptom. Two cases: abandon during prep (wave 0) and mid-wave with
 * enemies alive (shutdown has to tear down live entities).
 */
import { describe, expect, it } from 'vitest';
import Phaser from 'phaser';
import { BattleScene } from '../src/scenes/BattleScene';
import { PauseScene } from '../src/scenes/PauseScene';
import { MapSelectScene } from '../src/scenes/MapSelectScene';
import { DIFFICULTIES } from '../src/core/Difficulty';
import { MAPS } from '../src/data';

let clock = 0;
/** drive n game steps synchronously (stands in for the RAF loop) */
function pump(game: Phaser.Game, n = 1): void {
  for (let i = 0; i < n; i++) {
    clock += 16.7;
    game.step(clock, 16.7);
  }
}

/**
 * Synthesise a real mouse click at game coordinates through Phaser's input
 * pipeline (canvas listeners -> hit test -> button callback). The browser
 * freeze lived in this path, so the harness must exercise it too, not call
 * scene methods directly.
 */
function clickAt(game: Phaser.Game, x: number, y: number): void {
  const canvas = game.canvas as HTMLCanvasElement;
  const opts = { bubbles: true, clientX: x, clientY: y, button: 0 };
  canvas.dispatchEvent(new window.MouseEvent('mousemove', opts));
  canvas.dispatchEvent(new window.MouseEvent('mousedown', opts));
  canvas.dispatchEvent(new window.MouseEvent('mouseup', opts));
}

/** start a battle the way MapSelect does (ScenePlugin.start stops the caller) */
function startBattle(game: Phaser.Game): void {
  const mapSelect = game.scene.getScene('MapSelectScene') as Phaser.Scene;
  mapSelect.scene.start('BattleScene', { mapId: 'whistleworks', difficulty: 'engineer' });
  pump(game, 3);
  expect(mapSelect.scene.isActive()).toBe(false);
  expect((game.scene.getScene('BattleScene') as Phaser.Scene).scene.isActive()).toBe(true);
}

function makeGame(): Phaser.Game {
  const game = new Phaser.Game({
    // CANVAS (not HEADLESS): Game.step pre-renders, and HEADLESS leaves
    // the renderer null; jsdom + @napi-rs/canvas give the 2d context
    type: Phaser.CANVAS,
    width: 1280,
    height: 720,
    banner: false,
    audio: { noAudio: true },
    // MapSelect first: its create() is data-free and can auto-boot
    scene: [MapSelectScene, BattleScene, PauseScene],
  });
  // jsdom can still report readyState 'loading' after the test env is up;
  // Phaser waits for DOMContentLoaded in that case, and jsdom already
  // fired it — nudge the listener manually so boot runs
  if (!game.isRunning) {
    document.dispatchEvent(new window.Event('DOMContentLoaded'));
  }
  // TextureManager waits for its three base64 default textures to decode,
  // and jsdom never decodes images — build them synchronously from canvas
  // elements, then release the gate by hand so boot completes and the
  // scene graph comes up
  const mk = (key: string, size = 32): void => {
    const c = document.createElement('canvas');
    c.width = size;
    c.height = size;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, size, size);
    game.textures.addCanvas(key, c);
  };
  for (const key of ['__DEFAULT', '__MISSING', '__WHITE']) mk(key);
  // placeholder textures for the generated-art family so the textures.exists
  // gates take their painted branches in tests too (jsdom cannot decode
  // PNGs). Without these the harness only exercised the fallback paths and
  // missed the stale-badge crash that froze re-entry into map select.
  for (const id of Object.keys(DIFFICULTIES)) mk(`ui_difficulty_${id}`);
  for (const map of MAPS) mk(`thumb_${map.id}`);
  mk('ui_trophy');
  game.textures.emit(Phaser.Textures.Events.READY);
  // identity rects come from tests/setup-canvas.ts (jsdom has no layout)
  pump(game, 3);
  return game;
}

/** pause via the HUD button's path, then run the two-step abandon confirm */
function abandonRun(game: Phaser.Game): void {
  const battle = game.scene.getScene('BattleScene') as unknown as { pauseGame(): void };
  battle.pauseGame();
  pump(game, 3);
  const pause = game.scene.getScene('PauseScene') as unknown as PauseScene;
  expect(pause.scene.isActive()).toBe(true);
  // Abandon Run sits at (GAME_W/2, GAME_H/2 + 152) = (640, 512)
  clickAt(game, 640, 512); // arm
  pump(game, 2);
  clickAt(game, 640, 512); // abandon
  pump(game, 5);
  expect(game.scene.isActive('MapSelectScene')).toBe(true);
  expect(game.scene.isActive('BattleScene')).toBe(false);
  expect(game.scene.isActive('PauseScene')).toBe(false);
  // further steps must run clean (a throwing scene step = frozen canvas)
  pump(game, 10);
}

describe('abandon run chain', () => {
  it('returns to map select during prep', () => {
    const game = makeGame();
    try {
      expect(game.scene.isActive('MapSelectScene')).toBe(true);
      startBattle(game);
      abandonRun(game);
    } finally {
      game.destroy(true);
    }
  }, 20000);

  it('returns to map select mid-wave with enemies alive', () => {
    const game = makeGame();
    try {
      startBattle(game);
      const battle = game.scene.getScene('BattleScene') as unknown as {
        startWave(): void;
        enemies: unknown[];
      };
      battle.startWave();
      pump(game, 90); // let the first group spawn and walk
      expect(battle.enemies.length).toBeGreaterThan(0);
      abandonRun(game);
    } finally {
      game.destroy(true);
    }
  }, 20000);
});

describe('wave button same-frame double press (R5)', () => {
  it('does not drop the in-flight wave spawn queue', () => {
    const game = makeGame();
    try {
      startBattle(game);
      const battle = game.scene.getScene('BattleScene') as unknown as {
        director: { waveIndex: number; state: string };
        enemies: unknown[];
        endReveal(): void;
      };
      // The 1300ms opening camera reveal is wall-clock driven (Phaser's
      // TweenManager reads Date.now), so pumping cannot retire it
      // deterministically — skip it the way a click-skip would, then let one
      // step settle the camera so screen-space hit-testing is truthful.
      battle.endReveal();
      pump(game, 1);
      expect(battle.director.state).toBe('pre');
      const canvas = game.canvas as HTMLCanvasElement;
      const opts = { bubbles: true, clientX: 860, clientY: 32, button: 0 };
      // commit the pointer position in its own flush
      canvas.dispatchEvent(new window.MouseEvent('mousemove', opts));
      pump(game, 1);
      // Two mousedowns queued in ONE flush — the same-frame multi-touch
      // race: both object events dispatch before the scene update hides the
      // button (Hud.setNextWave(null) runs a frame late).
      canvas.dispatchEvent(new window.MouseEvent('mousedown', opts));
      canvas.dispatchEvent(new window.MouseEvent('mousedown', opts));
      canvas.dispatchEvent(new window.MouseEvent('mouseup', opts));
      canvas.dispatchEvent(new window.MouseEvent('mouseup', opts));
      pump(game, 1);
      // Without the state guard the second press re-queues the NEXT wave and
      // startNextWave resets pending — waveIndex would jump to 1 and every
      // not-yet-spawned enemy of wave 1 would be silently dropped.
      expect(battle.director.waveIndex).toBe(0);
      expect(battle.director.state).toBe('spawning');
      // wave 1's spawn queue survives: enemies actually appear
      pump(game, 120);
      expect(battle.enemies.length).toBeGreaterThan(0);
    } finally {
      game.destroy(true);
    }
  }, 20000);
});
