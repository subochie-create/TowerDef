// @vitest-environment jsdom
// DailyScene imports Phaser (UMD dist under vitest), so this needs jsdom.
/**
 * R9: crossing UTC midnight while browsing the daily briefing must not leave
 * the scene serving yesterday's challenge. Pins the ~1 Hz rollover check in
 * update(): when todayKey() drifts from the rendered displayedKey, the scene
 * restarts and re-renders with the new day. (The click-time re-derivation in
 * start() is structural — start() calls getDaily(todayKey()) at click — and
 * launching a battle would need the full scene harness.)
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import Phaser from 'phaser';
import { DailyScene } from '../src/scenes/DailyScene';
import { todayKey } from '../src/core/Daily';

let clock = 0;
/** drive n game steps synchronously (stands in for the RAF loop) */
function pump(game: Phaser.Game, n = 1): void {
  for (let i = 0; i < n; i++) {
    clock += 16.7;
    game.step(clock, 16.7);
  }
}

function makeGame(): Phaser.Game {
  const game = new Phaser.Game({
    type: Phaser.CANVAS,
    width: 1280,
    height: 720,
    banner: false,
    audio: { noAudio: true },
    scene: [DailyScene],
  });
  // jsdom can still report readyState 'loading'; nudge the boot listener
  if (!game.isRunning) {
    document.dispatchEvent(new window.Event('DOMContentLoaded'));
  }
  // base64 default textures never decode in jsdom — build them synchronously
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
  game.textures.emit(Phaser.Textures.Events.READY);
  pump(game, 3);
  return game;
}

interface DailySceneInternals {
  displayedKey: string;
  update(time: number, delta: number): void;
}

describe('DailyScene midnight rollover (R9)', () => {
  let game: Phaser.Game | undefined;

  afterEach(() => {
    vi.useRealTimers();
    game?.destroy(true);
    game = undefined;
  });

  it('restarts the briefing when UTC midnight is crossed while browsing', () => {
    game = makeGame();
    const scene = game.scene.getScene('DailyScene') as unknown as DailySceneInternals;
    // booted under the real clock: the briefing shows today
    expect(scene.displayedKey).toBe(todayKey());

    // freeze the clock 26h ahead — any 26h span crosses UTC midnight
    const tomorrow = new Date(Date.now() + 26 * 3600 * 1000);
    vi.useFakeTimers();
    vi.setSystemTime(tomorrow);
    const expectedKey = todayKey(); // now follows the fake clock
    expect(expectedKey).not.toBe(scene.displayedKey);

    // the scene's update accumulates delta; past 1s it compares the day key
    // and restarts the scene on mismatch
    scene.update(0, 1200);
    pump(game, 3); // let the queued scene.restart() process
    expect(scene.displayedKey).toBe(expectedKey);
  });

  it('does not restart while the day key is unchanged', () => {
    game = makeGame();
    const scene = game.scene.getScene('DailyScene') as unknown as DailySceneInternals;
    const before = scene.displayedKey;
    // sub-second deltas never trigger the check; a 1s tick on the same day
    // re-checks and stays put
    scene.update(0, 600);
    scene.update(600, 600);
    pump(game, 2);
    expect(scene.displayedKey).toBe(before);
  });
});
