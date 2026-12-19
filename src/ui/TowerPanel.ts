import Phaser from 'phaser';
import type { TowerDef } from '../core/types';
import { GAME_W, GAME_H, PLAY_TOP } from '../core/types';
import { drawBrassFrame } from './panel';
import { makeButton } from './Button';
import { spellStripWidth } from './SpellBar';

export interface TowerPanelCallbacks {
  onSelect(towerId: string, pointerId: number): void;
  onCancel(): void;
}

interface TowerButton {
  id: string;
  bg: Phaser.GameObjects.Rectangle | Phaser.GameObjects.NineSlice;
  plate: Phaser.GameObjects.Rectangle;
  icon: Phaser.GameObjects.Rectangle | Phaser.GameObjects.Image;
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

      // Layout (user-directed, rebalanced): the tower render sits VERTICALLY
      // CENTERED on the button at the left; the text column (name over cost)
      // starts right after it. Measured kit geometry: the 320x96 source has
      // 20-21px vertical bands, and Phaser's NineSlice draws strips 1:1 while
      // the center quad squeezes the leftover source — so slicing at 12 puts
      // a ~5px squeezed-band sliver against each 12px strip (top brass ends
      // ~657, bottom starts ~690.5); that is the safe field. The 20px icon +
      // narrow column buy the name an ~87px wrap = 13 chars at 11px
      // monospace; every name fits one line (longest 12 chars). Both rows sit
      // inside the field: name at y-8 (block 660.5..671.5, 11px lines),
      // cost/hotkey at y+7 (block 675..687, 12px) — 3.5px clearance from the
      // band slivers above and below, 3.5px between the rows; the pair
      // centers on the field.
      const cardW = slotW - 8;
      const left = x - cardW / 2;
      const iconX = left + 20;
      const textX = left + 34;
      const nameWrap = cardW - 44;
      const costY = y + 7;

      // cards are real kit buttons now (hover/pressed/disabled states);
      // selection shows via the ring refreshStyles draws
      const btn = makeButton(scene, x, y, '', () => {}, {
        width: cardW,
        height: 68,
        depth: 61,
        inset: 12,
      });
      const bg = btn.bg;
      bg.on('pointerdown', (pointer: Phaser.Input.Pointer) => cb.onSelect(def.id, pointer.id));

      // dim plate + miniature tower render (painted sheet when present, else
      // the vector function glyph), centered on the button height
      const plate = scene.add.rectangle(iconX, y, 20, 20, 0x11151f, 0.45).setDepth(62);
      const artKey = `tower-${def.id}-t0`;
      let icon: Phaser.GameObjects.Rectangle | Phaser.GameObjects.Image;
      if (scene.textures.exists(artKey)) {
        const srcW = scene.textures.get(artKey).getSourceImage().width || 80;
        icon = scene.add.image(iconX, y, artKey).setScale(20 / srcW).setDepth(63);
      } else {
        this.drawGlyph(iconG, def.id, iconX, y, def.color);
        icon = plate;
      }
      const name = scene.add
        .text(textX, y - 8, def.name, {
          fontFamily: 'monospace',
          fontSize: '11px',
          color: '#eaf6f6',
          wordWrap: { width: nameWrap },
        })
        .setOrigin(0, 0.5)
        .setDepth(62);
      const cost = scene.add
        .text(textX, costY, `⚙ ${costOf(def.id)}`, {
          fontFamily: 'monospace',
          fontSize: '12px',
          color: '#d9a441',
        })
        .setOrigin(0, 0.5)
        .setDepth(62);
      const hotkey = scene.add
        .text(left + cardW - 19, costY, `[${def.hotkey}]`, {
          fontFamily: 'monospace',
          fontSize: '10px',
          color: '#8292b0',
        })
        .setOrigin(1, 0.5)
        .setDepth(62);

      this.buttons.set(def.id, { id: def.id, bg, plate, icon, name, cost, hotkey });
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

  /** Crisp vector function glyph per tower (stands in for the painted sheet). */
  private drawGlyph(
    g: Phaser.GameObjects.Graphics,
    id: string,
    x: number,
    y: number,
    color: number,
  ): void {
    switch (id) {
      case 'rivet': {
        // nail burst: three spikes from a centre pin
        for (const a of [-0.5, 0, 0.5]) {
          g.lineStyle(2, color, 0.95).lineBetween(x, y, x + Math.cos(a) * 11, y + Math.sin(a) * 11);
        }
        g.fillStyle(color, 0.95).fillCircle(x, y, 3);
        break;
      }
      case 'cannon': {
        // angled barrel + shell + steam puffs
        g.lineStyle(4, color, 0.95).lineBetween(x - 8, y + 8, x + 6, y - 6);
        g.fillStyle(color, 0.95).fillCircle(x + 8, y - 8, 3.5);
        g.fillStyle(color, 0.6).fillCircle(x - 9, y - 7, 2).fillCircle(x - 5, y - 10, 1.5);
        break;
      }
      case 'arc': {
        // lightning bolt
        g.lineStyle(2.5, color, 0.95);
        g.lineBetween(x + 3, y - 11, x - 4, y + 1);
        g.lineBetween(x - 4, y + 1, x + 2, y + 1);
        g.lineBetween(x + 2, y + 1, x - 3, y + 11);
        break;
      }
      case 'cryo': {
        // snowflake: three axes + tip dots
        for (let i = 0; i < 3; i++) {
          const a = (i / 3) * Math.PI;
          g.lineStyle(2, color, 0.95).lineBetween(
            x - Math.cos(a) * 10,
            y - Math.sin(a) * 10,
            x + Math.cos(a) * 10,
            y + Math.sin(a) * 10,
          );
        }
        g.fillStyle(color, 0.95);
        for (let i = 0; i < 6; i++) {
          const a = (i / 6) * Math.PI * 2;
          g.fillCircle(x + Math.cos(a) * 10, y + Math.sin(a) * 10, 1.6);
        }
        break;
      }
      case 'chem': {
        // spray cone + droplets
        g.lineStyle(2, color, 0.95).lineBetween(x - 9, y + 6, x + 2, y - 2);
        g.lineBetween(x - 9, y + 6, x + 4, y + 8);
        g.fillStyle(color, 0.95);
        g.fillCircle(x + 7, y - 4, 2).fillCircle(x + 9, y + 2, 1.6).fillCircle(x + 6, y + 7, 1.4);
        break;
      }
      case 'longbarrel': {
        // rail-spike scope: crosshair
        g.lineStyle(2, color, 0.95).strokeCircle(x, y, 8);
        g.lineBetween(x, y - 12, x, y - 5);
        g.lineBetween(x, y + 5, x, y + 12);
        g.lineBetween(x - 12, y, x - 5, y);
        g.lineBetween(x + 5, y, x + 12, y);
        g.fillStyle(color, 0.95).fillCircle(x, y, 2);
        break;
      }
      case 'flak': {
        // arcing shell + airburst
        g.lineStyle(2, color, 0.95);
        g.beginPath();
        g.arc(x - 6, y + 8, 12, -Math.PI * 0.45, -Math.PI * 0.05);
        g.strokePath();
        g.fillStyle(color, 0.95);
        for (let i = 0; i < 6; i++) {
          const a = (i / 6) * Math.PI * 2;
          g.fillCircle(x + 7 + Math.cos(a) * 5, y - 5 + Math.sin(a) * 5, 1.4);
        }
        break;
      }
      default: {
        // workshop: gear + wrench
        g.lineStyle(2, color, 0.95).strokeCircle(x - 3, y + 2, 6);
        for (let i = 0; i < 6; i++) {
          const a = (i / 6) * Math.PI * 2;
          g.lineBetween(
            x - 3 + Math.cos(a) * 6,
            y + 2 + Math.sin(a) * 6,
            x - 3 + Math.cos(a) * 9,
            y + 2 + Math.sin(a) * 9,
          );
        }
        g.lineStyle(2.5, color, 0.95).lineBetween(x + 2, y - 2, x + 10, y - 10);
        g.fillStyle(color, 0.95).fillCircle(x + 10, y - 10, 2.5);
        break;
      }
    }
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
      btn.plate.setAlpha(alpha);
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
      btn.plate.destroy();
      if (btn.icon !== btn.plate) btn.icon.destroy();
      btn.name.destroy();
      btn.cost.destroy();
      btn.hotkey.destroy();
    }
    this.buttons.clear();
  }
}
