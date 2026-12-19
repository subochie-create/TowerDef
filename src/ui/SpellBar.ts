import Phaser from 'phaser';
import type { SpellDef } from '../core/types';

export interface SpellSlotState {
  cdLeft: number;
  cdTotal: number;
  selected: boolean;
}

interface Slot {
  def: SpellDef;
  x: number;
  bg: Phaser.GameObjects.Rectangle | Phaser.GameObjects.NineSlice;
  icon: Phaser.GameObjects.Rectangle | Phaser.GameObjects.Image;
  keyText: Phaser.GameObjects.Text;
  cdText: Phaser.GameObjects.Text;
  mask: Phaser.GameObjects.Rectangle;
}

const BTN_W = 32;
const BTN_H = 56;
const BTN_Y = 680;

/**
 * Width of the left strip TowerPanel reserves for spell slots: last slot's
 * right edge (16 + pitch*(count-1) + BTN_W) plus an 8px margin. Deriving it
 * keeps a 5th spell from overlapping the first tower card.
 */
export function spellStripWidth(count: number): number {
  return count * (BTN_W + 4) + 12 + 8;
}

/** Bottom-left strip of spell buttons with cooldown masks. Lives in the tower panel row. */
export class SpellBar {
  private slots: Slot[] = [];
  /** selection rings (9-slice backgrounds can't carry strokes) */
  private readonly selG: Phaser.GameObjects.Graphics;

  constructor(scene: Phaser.Scene, spells: SpellDef[], onPick: (id: string, pointerId: number) => void) {
    // painted kit backing so the strip matches the tower-card buttons next
    // to it (flat rects read as programmer art beside the brass kit)
    const hasSkin = scene.textures.exists('ui_button_base');
    // smaller corner insets than the cards: the 32px slots can't afford the
    // card's 16px corner plates and still leave room for the icon
    const inset = 6;
    this.selG = scene.add.graphics().setDepth(64);
    spells.forEach((def, i) => {
      const x = 16 + i * (BTN_W + 4) + BTN_W / 2;

      const bg: Phaser.GameObjects.Rectangle | Phaser.GameObjects.NineSlice = hasSkin
        ? scene.add.nineslice(x, BTN_Y, 'ui_button_base', undefined, BTN_W, BTN_H, inset, inset, inset, inset)
        : scene.add
            .rectangle(x, BTN_Y, BTN_W, BTN_H, 0x1b2333, 1)
            .setStrokeStyle(1, 0x3a4664, 1);
      bg.setDepth(61);
      (bg as Phaser.GameObjects.Rectangle).setInteractive({
        useHandCursor: true,
        // touch target spans the 32px slot plus the 4px gap to each
        // neighbour (slot pitch is 36): edge-to-edge, zero overlap
        hitArea: new Phaser.Geom.Rectangle(-2, 0, BTN_W + 4, BTN_H),
        hitAreaCallback: Phaser.Geom.Rectangle.Contains,
      });
      bg.on('pointerdown', (pointer: Phaser.Input.Pointer) => onPick(def.id, pointer.id));

      const iconKey = `spell_${def.id}`;
      const icon = scene.textures.exists(iconKey)
        ? scene.add.image(x, BTN_Y - 10, iconKey).setScale(20 / 64).setDepth(62)
        : scene.add.rectangle(x, BTN_Y - 10, 16, 16, def.color, 1).setDepth(62);

      const keyText = scene.add
        .text(x, BTN_Y + 14, def.hotkey.toUpperCase(), {
          fontFamily: 'monospace',
          fontSize: '12px',
          color: '#eaf6f6',
        })
        .setOrigin(0.5)
        .setDepth(63);

      const cdText = scene.add
        .text(x, BTN_Y, '', {
          fontFamily: 'monospace',
          fontSize: '15px',
          color: '#ffffff',
        })
        .setOrigin(0.5)
        .setDepth(64);

      const mask = scene.add
        .rectangle(x, BTN_Y - BTN_H / 2, BTN_W, 0, 0x000000, 0.55)
        .setOrigin(0.5, 0)
        .setDepth(63);

      this.slots.push({ def, x, bg, icon, keyText, cdText, mask });
    });
  }

  /** Called every frame by BattleScene. */
  update(states: Map<string, SpellSlotState>): void {
    this.selG.clear();
    for (const slot of this.slots) {
      const st = states.get(slot.def.id);
      if (!st) continue;
      const frac = st.cdTotal > 0 ? Math.max(0, Math.min(1, st.cdLeft / st.cdTotal)) : 0;

      slot.mask.height = BTN_H * frac;
      slot.cdText.setText(frac > 0 ? `${Math.ceil(st.cdLeft)}` : '');
      const ready = frac === 0;
      slot.bg.setAlpha(ready ? 1 : 0.65);
      slot.icon.setAlpha(ready ? 1 : 0.5);
      slot.keyText.setAlpha(ready ? 1 : 0.5);
      if (st.selected) {
        this.selG.lineStyle(2, 0xd9a441, 0.9);
        this.selG.strokeRect(slot.x - BTN_W / 2 - 1.5, BTN_Y - BTN_H / 2 - 1.5, BTN_W + 3, BTN_H + 3);
      }
    }
  }

  destroy(): void {
    this.selG.destroy();
    for (const s of this.slots) {
      s.bg.destroy();
      s.icon.destroy();
      s.keyText.destroy();
      s.cdText.destroy();
      s.mask.destroy();
    }
    this.slots = [];
  }
}
