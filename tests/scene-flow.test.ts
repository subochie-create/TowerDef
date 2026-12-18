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

let clock = 0;
/** drive n game steps synchronously (stands in for the RAF loop) */
function pump(game: Phaser.Game, n = 1): void {
  for (let i = 0; i < n; i++) {
    clock += 16.7;
    game.step(clock, 16.7);
  }
}

const fakeButton = {
  label: {
    setColor(): unknown {
      return fakeButton.label;
    },
    setText(): unknown {
      return fakeButton.label;
    },
  },
};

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
  for (const key of ['__DEFAULT', '__MISSING', '__WHITE']) {
    const c = document.createElement('canvas');
    c.width = 32;
    c.height = 32;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, 32, 32);
    game.textures.addCanvas(key, c);
  }
  game.textures.emit(Phaser.Textures.Events.READY);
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
  const confirm = (p: PauseScene) =>
    (p as unknown as { confirmAbandon(b: unknown): void }).confirmAbandon(fakeButton);
  confirm(pause); // arm
  pump(game, 2);
  confirm(pause); // abandon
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
      game.scene.start('BattleScene', { mapId: 'whistleworks', difficulty: 'engineer' });
      pump(game, 3);
      expect(game.scene.getScene('BattleScene').scene.isActive()).toBe(true);
      abandonRun(game);
    } finally {
      game.destroy(true);
    }
  }, 20000);

  it('returns to map select mid-wave with enemies alive', () => {
    const game = makeGame();
    try {
      game.scene.start('BattleScene', { mapId: 'whistleworks', difficulty: 'engineer' });
      pump(game, 3);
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