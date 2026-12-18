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

new Phaser.Game(config);

// PWA: register the service worker in production builds (offline play +
// home-screen install). The dev server is exempt — HMR hates service workers.
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`).catch(() => {
      // offline support is a bonus; never break the game over it
    });
  });
}
