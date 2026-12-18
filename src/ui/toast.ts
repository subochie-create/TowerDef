import Phaser from 'phaser';
import { achievements } from '../core/Achievements';

/**
 * Temporary achievement toast: slides in from the LEFT edge (the right side
 * belongs to the SelectionPanel), holds, fades out. Simultaneous unlocks
 * stack downward so multi-award moments stay readable. Non-interactive so it
 * never blocks input. Safe to call from any scene.
 */
const W = 268;
const H = 56;
const X = 16;
const Y0 = 104;
const STACK = 64;

/** live toasts across scenes; drives the stack offset */
let liveToasts = 0;

export function showAchievementToast(scene: Phaser.Scene, id: string): void {
  const title = achievements.titleOf(id);
  const slot = liveToasts++;
  const y = Y0 + slot * STACK;

  const bg = scene.add
    .rectangle(X, y, W, H, 0x1b2333, 0.96)
    .setStrokeStyle(1, 0xd9a441, 1)
    .setOrigin(0, 0.5)
    .setDepth(300)
    .setAlpha(0);
  const trophy = scene.add
    .text(X + 14, y, '🏆', { fontSize: '24px' })
    .setOrigin(0, 0.5)
    .setDepth(301)
    .setAlpha(0);
  const label = scene.add
    .text(X + W - 14, y - 11, 'ACHIEVEMENT UNLOCKED', {
      fontFamily: 'monospace',
      fontSize: '10px',
      color: '#d9a441',
    })
    .setOrigin(1, 0.5)
    .setDepth(301)
    .setAlpha(0);
  const name = scene.add
    .text(X + W - 14, y + 9, title, {
      fontFamily: 'monospace',
      fontSize: '15px',
      color: '#eaf6f6',
    })
    .setOrigin(1, 0.5)
    .setDepth(301)
    .setAlpha(0);

  const objs = [bg, trophy, label, name];
  const startX = -60; // slide in from the left
  for (const o of objs) o.x += startX;
  scene.tweens.add({
    targets: objs,
    x: `-=${startX}`,
    alpha: 1,
    duration: 320,
    ease: 'Cubic.easeOut',
  });

  // release the stack slot exactly once, whether the timer fires or the
  // scene shuts down first (shutdown kills the pending timer)
  let released = false;
  const release = () => {
    if (released) return;
    released = true;
    liveToasts = Math.max(0, liveToasts - 1);
  };
  scene.time.delayedCall(3400, () => {
    release();
    if (!scene.sys.isActive()) {
      objs.forEach((o) => o.destroy());
      return;
    }
    scene.tweens.add({
      targets: objs,
      alpha: 0,
      duration: 420,
      onComplete: () => objs.forEach((o) => o.destroy()),
    });
  });
  scene.events.once('shutdown', () => {
    release();
    objs.forEach((o) => o.destroy());
  });
}