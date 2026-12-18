import Phaser from 'phaser';
import type { TowerDef } from '../core/types';
import { GAME_W, GAME_H, PLAY_TOP } from '../core/types';
import { drawBrassFrame, drawGearIcon } from './panel';
import { spellStripWidth } from './SpellBar';

export interface TowerPanelCallbacks {
  onSelect(towerId: string, pointerId: number): void;
  onCancel(): void;
}

interface TowerButton {
  id: string;
  bg: Phaser.GameObjects.Rectangle | Phaser.GameObjects.NineSlice;
  icon: Phaser.GameObjects.Rectangle;
  name: Phaser.GameObjects.Text;
  cost: Phaser.GameObjects.Text;
  hotkey: Phaser.GameObjects.Text;
}

/** Bottom bar with one button per tower type. */
export class TowerPanel {
  private readonly bg: Phaser.GameObjects.Rectangle;
  private readonly iconG: Phaser.GameObjects.Graphics;
  private readonly frame: Phaser.GameObjects.Graphics | Phaser.GameObjects.NineSlice;
  private readonly buttons = new Map<string, TowerButton>();
  /** selection ring: 9-slice backgrounds can't carry a stroke */
  private readonly selG: Phaser.GameObjects.Graphics;
  private readonly skinned: boolean;
  private readonly cancelBg: Phaser.GameObjects.Rectangle;
  private readonly cancelLabel: Phaser.GameObjects.Text;
  private selectedId: string | null = null;
  private gold = 0;
  private costOf: (id: string) => number;

  constructor(
    scene: Phaser.Scene,
    towers: TowerDef[],
    cb: TowerPanelCallbacks,
    costOf: (id: string) => number,
    spellCount: number,
  ) {
    this.costOf = costOf;
    const h = GAME_H - 640;
    this.bg = scene.add
      .rectangle(GAME_W / 2, 640 + h / 2, GAME_W, h, 0x11151f, 0.95)
      .setDepth(60);
    this.skinned = scene.textures.exists('ui_button_base');
    this.selG = scene.add.graphics().setDepth(63);
    this.frame = drawBrassFrame(scene, GAME_W / 2, 640 + h / 2, GAME_W, h, 60, {
      rivets: false,
      rivetEvery: 64,
    });

    // Layout: reserve a left strip for the SpellBar, then split the rest.
    const SPELL_STRIP = spellStripWidth(spellCount);
    const slotW = Math.floor((GAME_W - SPELL_STRIP) / towers.length);
    const startX = SPELL_STRIP + slotW / 2;

    // gear accent on every tower icon (one shared graphics, above the plates)
    const iconG = scene.add.graphics().setDepth(63);
    this.iconG = iconG;

    towers.forEach((def, i) => {
      const x = startX + i * slotW;
      const y = 640 + h / 2;

      const bg = scene.add
        .rectangle(x, y, slotW - 8, h - 16, 0x1b2333, 1)
        .setStrokeStyle(1, 0x3a4664, 1)
        .setDepth(61)
        .setInteractive({ useHandCursor: true });
      bg.on('pointerdown', (pointer: Phaser.Input.Pointer) => cb.onSelect(def.id, pointer.id));

      const icon = scene.add
        .rectangle(x - slotW / 2 + 24, y, 20, 20, def.color, 1)
        .setDepth(62);
      drawGearIcon(iconG, x - slotW / 2 + 24, y, 7, 0x1b1410, 0.6);
      const name = scene.add
        .text(x - slotW / 2 + 40, y - 13, def.name, {
          fontFamily: 'monospace',
          fontSize: '11px',
          color: '#eaf6f6',
          wordWrap: { width: slotW - 52 },
        })
        .setOrigin(0, 0.5)
        .setDepth(62);
      const cost = scene.add
        .text(x - slotW / 2 + 40, y + 14, `⚙ ${costOf(def.id)}`, {
          fontFamily: 'monospace',
          fontSize: '12px',
          color: '#d9a441',
        })
        .setOrigin(0, 0.5)
        .setDepth(62);
      const hotkey = scene.add
        .text(x + slotW / 2 - 20, y + 14, `[${def.hotkey}]`, {
          fontFamily: 'monospace',
          fontSize: '10px',
          color: '#8292b0',
        })
        .setOrigin(0.5)
        .setDepth(62);

      this.buttons.set(def.id, { id: def.id, bg, icon, name, cost, hotkey });
    });

    // ✕ cancel — visible only while a card is selected. Touch devices have
    // no right-click or ESC, so placement needs an explicit way out.
    const cancelX = GAME_W - 36;
    const cancelY = PLAY_TOP / 2;
    this.cancelBg = scene.add
      .rectangle(cancelX, cancelY, 36, 36, 0x2a3550, 1)
      .setStrokeStyle(1, 0x4a5878, 1)
      .setDepth(63)
      .setVisible(false)
      .setInteractive({
        useHandCursor: true,
        hitArea: new Phaser.Geom.Rectangle(-4, -4, 44, 44),
        hitAreaCallback: Phaser.Geom.Rectangle.Contains,
      });
    this.cancelLabel = scene.add
      .text(cancelX, cancelY, '✕', {
        fontFamily: 'monospace',
        fontSize: '18px',
        color: '#eb4d5b',
      })
      .setOrigin(0.5)
      .setDepth(64)
      .setVisible(false);
    this.cancelBg.on('pointerdown', () => cb.onCancel());
  }

  setSelected(id: string | null): void {
    this.selectedId = id;
    this.refreshStyles();
  }

  setGold(gold: number): void {
    this.gold = gold;
    this.refreshStyles();
  }

  /** Update displayed costs (tree/perk modifiers can change them). */
  refreshCosts(): void {
    for (const btn of this.buttons.values()) {
      btn.cost.setText(`⚙ ${this.costOf(btn.id)}`);
    }
    this.refreshStyles();
  }

  private refreshStyles(): void {
    const showCancel = this.selectedId !== null;
    this.cancelBg.setVisible(showCancel);
    this.cancelLabel.setVisible(showCancel);
    for (const btn of this.buttons.values()) {
      const affordable = this.gold >= this.costOf(btn.id);
      const selected = this.selectedId === btn.id;
      if (btn.bg instanceof Phaser.GameObjects.Rectangle) {
        btn.bg.setFillStyle(selected ? 0x2e4a3a : 0x1b2333, 1);
        btn.bg.setStrokeStyle(selected ? 2 : 1, selected ? 0x6ab04c : 0x3a4664, 1);
      }
      const alpha = affordable ? 1 : 0.45;
      btn.icon.setAlpha(alpha);
      btn.name.setAlpha(alpha);
      btn.cost.setAlpha(alpha);
      btn.cost.setColor(affordable ? '#d9a441' : '#eb4d5b');
      btn.hotkey.setAlpha(alpha);
    }
    // skin mode: selection shows as a ring around the card
    this.selG.clear();
    if (this.skinned && this.selectedId) {
      const btn = this.buttons.get(this.selectedId);
      if (btn) {
        const bw = btn.bg.width;
        const bh = btn.bg.height;
        this.selG
          .lineStyle(2, 0x6ab04c, 0.9)
          .strokeRect(btn.bg.x - bw / 2 - 2, btn.bg.y - bh / 2 - 2, bw + 4, bh + 4);
      }
    }
  }

  destroy(): void {
    this.selG.destroy();
    this.bg.destroy();
    this.iconG.destroy();
    this.frame.destroy();
    this.cancelBg.destroy();
    this.cancelLabel.destroy();
    for (const btn of this.buttons.values()) {
      btn.bg.destroy();
      btn.icon.destroy();
      btn.name.destroy();
      btn.cost.destroy();
      btn.hotkey.destroy();
    }
    this.buttons.clear();
  }
}
