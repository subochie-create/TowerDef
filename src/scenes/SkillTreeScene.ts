import Phaser from 'phaser';
import { drawBlueprintBackground } from '../ui/panel';
import { GAME_W, GAME_H, type SkillBranch, type SkillNodeDef } from '../core/types';
import { SKILL_NODES, SPELLS, nodeById } from '../data';
import { saveManager } from '../core/SaveManager';
import { makeButton } from '../ui/Button';
import { BRASS, drawGearIcon } from '../ui/panel';
import { achievements } from '../core/Achievements';

const BRANCHES: { id: SkillBranch; label: string; color: number }[] = [
  { id: 'ordnance', label: 'ORDNANCE', color: 0xe07a3f },
  { id: 'engineering', label: 'ENGINEERING', color: 0xd9a441 },
  { id: 'artifice', label: 'ARTIFICE', color: 0x6fc3df },
  { id: 'fortification', label: 'FORTIFICATION', color: 0x6ab04c },
];

const COL_W = 300;
const CARD_W = 280;
const CARD_H = 88;

export class SkillTreeScene extends Phaser.Scene {
  constructor() {
    super('SkillTreeScene');
  }

  create(): void {
    const save = saveManager.load();
    const owned = new Set(save.tree);
    const totalStars = saveManager.totalStars(save);

    drawBlueprintBackground(this);
    this.add
      .text(GAME_W / 2, 36, 'ENGINEER\'S BLUEPRINTS', {
        fontFamily: 'monospace',
        fontSize: '30px',
        color: '#d9a441',
      })
      .setOrigin(0.5)
      .setDepth(1);

    this.add
      .text(GAME_W / 2, 78, `Blueprint Points: ${save.bp}    ·    Campaign stars: ${totalStars}`, {
        fontFamily: 'monospace',
        fontSize: '16px',
        color: '#6fc3df',
      })
      .setOrigin(0.5)
      .setDepth(1);

    // card positions (needed for prerequisite connector wires)
    const pos = new Map<string, { cx: number; top: number }>();
    BRANCHES.forEach((branch, col) => {
      const cx = 20 + col * COL_W + COL_W / 2;
      const nodes = SKILL_NODES.filter((n) => n.branch === branch.id);
      nodes.forEach((node, i) => pos.set(node.id, { cx, top: 168 + i * (CARD_H + 12) }));
    });

    // prerequisite wires behind the cards, gear joint at the midpoint
    const wires = this.add.graphics().setDepth(0);
    for (const node of SKILL_NODES) {
      for (const reqId of node.requires ?? []) {
        const a = pos.get(reqId);
        const b = pos.get(node.id);
        if (!a || !b) continue;
        const lit = owned.has(reqId) && owned.has(node.id);
        wires.lineStyle(2, lit ? 0x6ab04c : 0x2a3550, 1);
        wires.lineBetween(a.cx, a.top + CARD_H, b.cx, b.top);
        drawGearIcon(wires, (a.cx + b.cx) / 2, (a.top + CARD_H + b.top) / 2, 4, lit ? 0x6ab04c : 0x3a4664);
      }
    }

    // shared graphics for the per-card gear icons
    const icons = this.add.graphics().setDepth(2);

    BRANCHES.forEach((branch, col) => {
      const cx = 20 + col * COL_W + COL_W / 2;
      this.add
        .text(cx, 128, branch.label, {
          fontFamily: 'monospace',
          fontSize: '17px',
          color: `#${branch.color.toString(16).padStart(6, '0')}`,
        })
        .setOrigin(0.5)
        .setDepth(1);

      const nodes = SKILL_NODES.filter((n) => n.branch === branch.id);
      nodes.forEach((node, i) => {
        this.renderNode(node, cx, 168 + i * (CARD_H + 12), owned, save.bp, totalStars, icons);
      });
    });

    // respec: full refund, free (design: encourage experimentation)
    const refund = save.tree.reduce((sum, id) => sum + (nodeById.get(id)?.cost ?? 0), 0);
    makeButton(
      this,
      GAME_W / 2 - 130,
      GAME_H - 36,
      refund > 0 ? `Respec (refund ${refund} BP)` : 'Respec (nothing bought)',
      () => {
        if (refund === 0) return;
        saveManager.update((d) => {
          d.bp += refund;
          d.tree = [];
          // remove tree-granted spells (story-gifted ones stay)
          const treeSpells = new Set(
            SPELLS.filter((s) => s.unlock === 'tree' && s.unlockNode).map((s) => s.id),
          );
          d.unlockedSpells = d.unlockedSpells.filter((id) => !treeSpells.has(id));
        });
        this.scene.restart();
      },
      { width: 260, height: 40, fontSize: 15 },
    );

    makeButton(this, GAME_W - 90, GAME_H - 36, 'Back', () => this.scene.start('MapSelectScene'), {
      width: 120,
      height: 40,
      fontSize: 15,
    });
  }

  private renderNode(
    node: SkillNodeDef,
    cx: number,
    top: number,
    owned: Set<string>,
    bp: number,
    totalStars: number,
    icons: Phaser.GameObjects.Graphics,
  ): void {
    const isOwned = owned.has(node.id);
    const reqsMet = (node.requires ?? []).every((r) => owned.has(r));
    const starsMet = (node.minStars ?? 0) <= totalStars;
    const affordable = bp >= node.cost;
    const available = !isOwned && reqsMet && starsMet && affordable;

    const bg = this.add
      .rectangle(cx, top + CARD_H / 2, CARD_W, CARD_H, isOwned ? 0x1e3326 : 0x1b2333, 1)
      .setStrokeStyle(isOwned ? 2 : 1, isOwned ? 0x6ab04c : available ? 0xd9a441 : 0x2a3550, 1)
      .setDepth(1);

    const alpha = isOwned || available ? 1 : 0.55;
    bg.setAlpha(alpha);

    // gear badge: green = owned, brass = buyable, dim = locked; the painted
    // node icons take over when the kit sheet is present
    const badgeX = cx - CARD_W / 2 + 20;
    const badgeY = top + 18;
    const gearKey = isOwned ? 'ui_gear_owned' : available ? 'ui_gear_buyable' : 'ui_gear_locked';
    if (this.textures.exists(gearKey)) {
      this.add.image(badgeX, badgeY, gearKey).setScale(16 / 64).setDepth(2).setAlpha(alpha);
    } else {
      drawGearIcon(
        icons,
        badgeX,
        badgeY,
        7,
        isOwned ? 0x6ab04c : available ? BRASS : 0x2a3550,
        alpha,
      );
    }

    this.add
      .text(cx - CARD_W / 2 + 34, top + 10, node.name, {
        fontFamily: 'monospace',
        fontSize: '14px',
        color: '#eaf6f6',
      })
      .setOrigin(0, 0)
      .setDepth(2)
      .setAlpha(alpha);

    this.add
      .text(cx + CARD_W / 2 - 12, top + 10, isOwned ? 'OWNED' : `${node.cost} BP`, {
        fontFamily: 'monospace',
        fontSize: '13px',
        color: isOwned ? '#6ab04c' : affordable ? '#d9a441' : '#eb4d5b',
      })
      .setOrigin(1, 0)
      .setDepth(2)
      .setAlpha(alpha);

    let desc = node.description;
    if (!reqsMet) {
      // show prerequisite NAMES, not raw node ids (for_1 reads as jargon)
      const names = (node.requires ?? []).map((r) => nodeById.get(r)?.name ?? r);
      desc = `Requires: ${names.join(', ')}`;
    } else if (!starsMet) desc = `Requires ${node.minStars} campaign stars`;
    this.add
      .text(cx - CARD_W / 2 + 12, top + 34, desc, {
        fontFamily: 'monospace',
        fontSize: '11px',
        color: '#8292b0',
        wordWrap: { width: CARD_W - 24 },
      })
      .setOrigin(0, 0)
      .setDepth(2)
      .setAlpha(alpha);

    if (available) {
      bg.setInteractive({ useHandCursor: true });
      bg.on('pointerdown', () => this.buy(node));
      bg.on('pointerover', () => bg.setFillStyle(0x24304a, 1));
      bg.on('pointerout', () => bg.setFillStyle(0x1b2333, 1));
    }
  }

  private buy(node: SkillNodeDef): void {
    saveManager.update((d) => {
      if (d.tree.includes(node.id)) return;
      if (d.bp < node.cost) return;
      if (!(node.requires ?? []).every((r) => d.tree.includes(r))) return;
      if ((node.minStars ?? 0) > this.saveStars(d)) return;

      d.bp -= node.cost;
      d.tree.push(node.id);

      // node may unlock a spell
      for (const spell of SPELLS) {
        if (spell.unlockNode === node.id && !d.unlockedSpells.includes(spell.id)) {
          d.unlockedSpells.push(spell.id);
        }
      }
    });
    // credit save-derived achievements (e.g. tree-first); silent — the scene
    // restarts immediately below, which would tear down a toast.
    achievements.refresh(false);
    this.scene.restart();
  }

  private saveStars(d: ReturnType<typeof saveManager.load>): number {
    return Object.values(d.stars).reduce((sum, n) => sum + n, 0);
  }
}
