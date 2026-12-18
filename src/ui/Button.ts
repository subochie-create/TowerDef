import Phaser from 'phaser';
import { audio } from '../core/AudioManager';

export interface UiButton {
  bg: Phaser.GameObjects.Rectangle;
  label: Phaser.GameObjects.Text;
  setText(text: string): void;
  setEnabled(enabled: boolean): void;
  onClick(fn: () => void): void;
  destroy(): void;
}

interface ButtonOpts {
  width?: number;
  height?: number;
  fontSize?: number;
  color?: number;
  bg?: number;
  /** depth for the background (label gets depth+1); use for overlay scenes */
  depth?: number;
}

/** Minimum touch-target side in game units; smaller buttons get an invisible hit-area pad. */
const MIN_TOUCH = 44;

/** Minimal themed button factory (greybox UI). */
export function makeButton(
  scene: Phaser.Scene,
  x: number,
  y: number,
  text: string,
  onClick: () => void,
  opts: ButtonOpts = {},
): UiButton {
  const w = opts.width ?? 120;
  const h = opts.height ?? 36;
  // pad the hit area (not the visuals) so small buttons stay tappable on phones
  const padX = Math.max(0, (MIN_TOUCH - w) / 2);
  const padY = Math.max(0, (MIN_TOUCH - h) / 2);
  const bg = scene.add
    .rectangle(x, y, w, h, opts.bg ?? 0x2a3550, 1)
    .setStrokeStyle(1, 0x4a5878, 1)
    .setDepth(61)
    .setInteractive({
      useHandCursor: true,
      hitArea: new Phaser.Geom.Rectangle(-padX, -padY, w + padX * 2, h + padY * 2),
      hitAreaCallback: Phaser.Geom.Rectangle.Contains,
    });

  const label = scene.add
    .text(x, y, text, {
      fontFamily: 'monospace',
      fontSize: `${opts.fontSize ?? 16}px`,
      color: '#eaf6f6',
    })
    .setOrigin(0.5)
    .setDepth(62);

  if (opts.depth !== undefined) {
    bg.setDepth(opts.depth);
    label.setDepth(opts.depth + 1);
  }

  bg.on('pointerdown', () => {
    if (bg.alpha > 0.4) {
      audio.play('click', { volume: 0.25 });
      onClick();
    }
  });
  bg.on('pointerover', () => {
    if (bg.alpha > 0.4) bg.setFillStyle(0x38466b, 1);
  });
  bg.on('pointerout', () => {
    if (bg.alpha > 0.4) bg.setFillStyle(opts.bg ?? 0x2a3550, 1);
  });

  return {
    bg,
    label,
    setText(t: string) {
      label.setText(t);
    },
    setEnabled(enabled: boolean) {
      bg.alpha = enabled ? 1 : 0.4;
      label.alpha = enabled ? 1 : 0.4;
      // drop the hover tint immediately; pointerout is skipped while dimmed
      if (enabled) bg.setFillStyle(opts.bg ?? 0x2a3550, 1);
      if (bg.input) bg.input.enabled = enabled;
    },
    onClick(fn: () => void) {
      bg.removeAllListeners('pointerdown');
      bg.on('pointerdown', () => {
        if (bg.alpha > 0.4) fn();
      });
    },
    destroy() {
      bg.destroy();
      label.destroy();
    },
  };
}
