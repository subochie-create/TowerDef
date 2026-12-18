import Phaser from 'phaser';
import { GAME_W } from '../core/types';
import { achievements } from '../core/Achievements';

/**
 * Temporary achievement toast: slides in top-right, holds, fades out.
 * Non-interactive so it never blocks input. Safe to call from any scene.
 */
export function showAchievementToast(scene: Phaser.Scene, id: string): void {
  const title = achievements.titleOf(id);
  const w = 268;
  const h = 56;
  const x = GAME_W - 16; // right edge (origin 1)
  const y = 104;

  const bg = scene.add
    .rectangle(x, y, w, h, 0x1b2333, 0.96)
    .setStrokeStyle(1, 0xd9a441, 1)
    .setOrigin(1, 0.5)
    .setDepth(300)
    .setAlpha(0);
  const trophy = scene.add
    .text(x - w + 14, y, '🏆', { fontSize: '24px' })
    .setOrigin(0, 0.5)
    .setDepth(301)
    .setAlpha(0);
  const label = scene.add
    .text(x - 44, y - 11, 'ACHIEVEMENT UNLOCKED', {
      fontFamily: 'monospace',
      fontSize: '10px',
      color: '#d9a441',
    })
    .setOrigin(1, 0.5)
    .setDepth(301)
    .setAlpha(0);
  const name = scene.add
    .text(x - 44, y + 9, title, {
      fontFamily: 'monospace',
      fontSize: '15px',
      color: '#eaf6f6',
    })
    .setOrigin(1, 0.5)
    .setDepth(301)
    .setAlpha(0);

  const objs = [bg, trophy, label, name];
  const startX = 60; // slide in from the right
  for (const o of objs) o.x += startX;
  scene.tweens.add({
    targets: objs,
    x: `-=${startX}`,
    alpha: 1,
    duration: 320,
    ease: 'Cubic.easeOut',
  });
  scene.time.delayedCall(3400, () => {
    if (!scene.sys.isActive()) return;
    scene.tweens.add({
      targets: objs,
      alpha: 0,
      duration: 420,
      onComplete: () => objs.forEach((o) => o.destroy()),
    });
  });
}