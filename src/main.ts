import Phaser from 'phaser';
import { GAME_W, GAME_H } from './core/types';
import { BootScene } from './scenes/BootScene';
import { PreloadScene } from './scenes/PreloadScene';
import { MainMenuScene } from './scenes/MainMenuScene';
import { MapSelectScene } from './scenes/MapSelectScene';
import { BattleScene } from './scenes/BattleScene';
import { ResultScene } from './scenes/ResultScene';
import { PauseScene } from './scenes/PauseScene';
import { SkillTreeScene } from './scenes/SkillTreeScene';
import { DialogueScene } from './scenes/DialogueScene';
import { CodexScene } from './scenes/CodexScene';
import { SettingsScene } from './scenes/SettingsScene';
import { AchievementsScene } from './scenes/AchievementsScene';
import { DailyScene } from './scenes/DailyScene';

const config: Phaser.Types.Core.GameConfig = {
  type: Phaser.AUTO,
  width: GAME_W,
  height: GAME_H,
  parent: 'game-container',
  backgroundColor: '#0f1626',
  scene: [
    BootScene,
    PreloadScene,
    MainMenuScene,
    MapSelectScene,
    BattleScene,
    ResultScene,
    PauseScene,
    SkillTreeScene,
    DialogueScene,
    CodexScene,
    SettingsScene,
    AchievementsScene,
    DailyScene,
  ],
  scale: {
    mode: Phaser.Scale.FIT,
    autoCenter: Phaser.Scale.CENTER_BOTH,
    // round the CSS canvas size to whole pixels — avoids subpixel blur when
    // phones/tablets upscale the 720p backing store
    autoRound: true,
  },
};

// Capture-mode error overlay: an uncaught exception in the RAF chain kills
// the game loop silently (frozen canvas, no console for most players). Paint
// the stack over the game instead so freezes are self-reporting.
function showFatal(message: string): void {
  if (document.getElementById('brasshold-fatal')) return;
  const div = document.createElement('div');
  div.id = 'brasshold-fatal';
  div.style.cssText =
    'position:fixed;inset:0;background:#0f1626;color:#eb4d5b;font:12px/1.5 monospace;' +
    'padding:24px;z-index:99999;white-space:pre-wrap;overflow:auto;';
  div.textContent = `Brasshold Siege hit a runtime error:\n\n${message}`;
  document.body.appendChild(div);
}
window.addEventListener('error', (e) =>
  showFatal(String((e as ErrorEvent).error?.stack ?? e.message)),
);
window.addEventListener('unhandledrejection', (e) =>
  showFatal(String((e as PromiseRejectionEvent).reason?.stack ?? e.reason)),
);

let game: Phaser.Game | undefined;
try {
  game = new Phaser.Game(config);
} catch (err) {
  showFatal(String((err as Error)?.stack ?? err));
}

// boot watchdog: a stalled boot (dead dependency, half-applied SW cache)
// presents as a black canvas with no cause; name it instead
window.setTimeout(() => {
  if (!game?.isRunning) {
    showFatal(
      'Boot stalled: the game loop never started.\n' +
        'Likely cause: a stale service-worker cache — hard-refresh (Ctrl+Shift+R) or open in a private window.',
    );
  }
}, 10000);

// PWA: register the service worker in production builds (offline play +
// home-screen install). The dev server is exempt — HMR hates service workers.
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`).catch(() => {
      // offline support is a bonus; never break the game over it
    });
  });
}
