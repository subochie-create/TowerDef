import Phaser from 'phaser';
import { audio } from '../core/AudioManager';

export interface UiButton {
  bg: Phaser.GameObjects.Rectangle | Phaser.GameObjects.NineSlice;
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
  /** 9-slice corner inset in px; default derives from the target size */
  inset?: number;
}

/** Minimum touch-target side in game units; smaller buttons get an invisible hit-area pad. */
const MIN_TOUCH = 44;

/**
 * Minimal themed button factory. When the painted kit (ART_PROMPTS §9) is
 * loaded the background is a 9-slice of ui_button_base with hover/pressed/
 * disabled state textures; otherwise the flat greybox rectangle.
 */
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
  const hasSkin = scene.textures.exists('ui_button_base');
  // insets must fit the target (34px corners on a 36px button collapse);
  // callers may override for dense controls where the inner field is tight
  const inset = opts.inset ?? Math.max(6, Math.min(24, Math.floor(w / 4), Math.floor(h / 4)));
  const bg = hasSkin
    ? scene.add.nineslice(x, y, 'ui_button_base', undefined, w, h, inset, inset, inset, inset)
    : scene.add
        .rectangle(x, y, w, h, opts.bg ?? 0x2a3550, 1)
        .setStrokeStyle(1, 0x4a5878, 1);
  bg.setDepth(61).setInteractive({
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

  let enabled = true;
  const setState = (state: 'base' | 'hover' | 'pressed' | 'disabled'): void => {
    if (hasSkin) (bg as Phaser.GameObjects.NineSlice).setTexture(`ui_button_${state}`);
  };
  const paint = (state: 'base' | 'hover' | 'pressed' | 'disabled'): void => {
    setState(state);
    if (!hasSkin) {
      const rect = bg as Phaser.GameObjects.Rectangle;
      rect.setFillStyle(state === 'hover' ? 0x38466b : state === 'pressed' ? 0x222b42 : (opts.bg ?? 0x2a3550), 1);
      if (bg.input) bg.input.enabled = enabled;
    }
  };

  bg.on('pointerover', () => {
    if (enabled) paint('hover');
  });
  bg.on('pointerout', () => {
    if (enabled) paint('base');
  });
  bg.on('pointerdown', () => {
    if (!enabled) return;
    paint('pressed');
    audio.play('click', { volume: 0.25 });
    onClick();
  });
  bg.on('pointerup', () => {
    if (enabled) paint('hover');
  });

  return {
    bg,
    label,
    setText(t: string) {
      label.setText(t);
    },
    setEnabled(en: boolean) {
      enabled = en;
      bg.alpha = en ? 1 : 0.4;
      label.alpha = en ? 1 : 0.4;
      paint(en ? 'base' : 'disabled');
      if (bg.input) bg.input.enabled = en;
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