import Phaser from 'phaser';
import { drawBlueprintBackground } from '../ui/panel';
import { bpForResult } from '../core/Balance';
import type { DifficultyId } from '../core/Difficulty';
import { GAME_W, GAME_H } from '../core/types';
import { MAPS, beatsFor, mapById } from '../data';
import { saveManager } from '../core/SaveManager';
import { makeButton } from '../ui/Button';
import { drawBrassFrame } from '../ui/panel';

export interface ResultData {
  mapId: string;
  difficulty: DifficultyId;
  won: boolean;
  stars: number;
  leaks: number;
}

export class ResultScene extends Phaser.Scene {
  constructor() {
    super('ResultScene');
  }

  create(data: ResultData): void {
    const map = mapById.get(data.mapId)!;
    this.applyProgress(data);

    // First victory: play the story outro over the results screen
    if (data.won && map.storyKey) {
      const beats = beatsFor(map.storyKey);
      const outro = beats[beats.length - 1];
      const save = saveManager.load();
      if (outro && outro.id !== beats[0]?.id && !save.seenStories.includes(outro.id)) {
        this.scene.launch('DialogueScene', { beatId: outro.id, overlay: true });
      }
    }

    drawBlueprintBackground(this);
    drawBrassFrame(this, GAME_W / 2, GAME_H / 2, GAME_W - 28, GAME_H - 28, 1);

    const title = this.add
      .text(GAME_W / 2, 130, data.won ? 'VICTORY' : 'DEFEAT', {
        fontFamily: 'monospace',
        fontSize: '56px',
        color: data.won ? '#6ab04c' : '#eb4d5b',
      })
      .setOrigin(0.5)
      .setDepth(1)
      .setAlpha(0)
      .setScale(1.25);
    this.tweens.add({ targets: title, alpha: 1, scale: 1, duration: 380, ease: 'Cubic.easeOut' });

    const sub = this.add
      .text(GAME_W / 2, 195, `${map.name} — ${map.waves.length} waves`, {
        fontFamily: 'monospace',
        fontSize: '18px',
        color: '#8292b0',
      })
      .setOrigin(0.5)
      .setDepth(1)
      .setAlpha(0);
    this.tweens.add({ targets: sub, alpha: 1, delay: 200, duration: 300 });

    if (data.won) {
      this.renderStars(data.stars);
      this.renderBpRollup(data.leaks);
    } else {
      this.add
        .text(GAME_W / 2, 270, 'The line broke. Regroup and try again.', {
          fontFamily: 'monospace',
          fontSize: '18px',
          color: '#8292b0',
        })
        .setOrigin(0.5)
        .setDepth(1);
    }

    const y = data.won ? 420 : 380;
    makeButton(this, GAME_W / 2 - 200, y, 'Retry', () => {
      this.scene.start('BattleScene', {
        mapId: data.mapId,
        difficulty: data.difficulty,
      });
    }, { width: 150, height: 46, fontSize: 18 });
    makeButton(this, GAME_W / 2, y, 'Map Select', () => {
      this.scene.start('MapSelectScene');
    }, { width: 170, height: 46, fontSize: 18 });
    makeButton(this, GAME_W / 2 + 200, y, 'Main Menu', () => {
      this.scene.start('MainMenuScene');
    }, { width: 170, height: 46, fontSize: 18 });
  }

  private lastBp = 0;

  /** Stars pop in one by one; earned ones get a shine sweep afterwards. */
  private renderStars(stars: number): void {
    for (let i = 0; i < 3; i++) {
      const earned = i < stars;
      const star = this.add
        .text(GAME_W / 2 + (i - 1) * 70, 260, earned ? '★' : '☆', {
          fontFamily: 'monospace',
          fontSize: '44px',
          color: earned ? '#d9a441' : '#3a4664',
        })
        .setOrigin(0.5)
        .setDepth(1)
        .setAlpha(0)
        .setScale(earned ? 0 : 1);
      const cfg: Phaser.Types.Tweens.TweenBuilderConfig = {
        targets: star,
        alpha: 1,
        duration: earned ? 320 : 280,
        delay: 350 + i * 260,
        ease: 'Back.easeOut',
      };
      if (earned) cfg.scale = 1;
      this.tweens.add(cfg);
    }
    if (stars === 0) return;
    const shine = this.add
      .rectangle(GAME_W / 2 - 150, 260, 30, 110, 0xffffff, 0)
      .setRotation(-0.3)
      .setDepth(2)
      .setBlendMode(Phaser.BlendModes.ADD);
    this.tweens.add({
      targets: shine,
      x: GAME_W / 2 + 150,
      duration: 550,
      delay: 350 + 2 * 260 + 200,
      ease: 'Sine.easeInOut',
      onUpdate: (tw) => {
        shine.setAlpha(Math.sin(tw.progress * Math.PI) * 0.28);
      },
      onComplete: () => shine.destroy(),
    });
  }

  /** Blueprint Points count up after the stars land. */
  private renderBpRollup(leaks: number): void {
    const label = this.add
      .text(GAME_W / 2, 320, `Leaks: ${leaks}   ·   Blueprint Points: +0`, {
        fontFamily: 'monospace',
        fontSize: '17px',
        color: '#6fc3df',
      })
      .setOrigin(0.5)
      .setDepth(1);
    const proxy = { v: 0 };
    this.tweens.add({
      targets: proxy,
      v: this.lastBp,
      duration: 800,
      delay: 700,
      ease: 'Cubic.easeOut',
      onUpdate: () => {
        label.setText(`Leaks: ${leaks}   ·   Blueprint Points: +${Math.round(proxy.v)}`);
      },
    });
  }

  /**
   * Persist stars/BP/completion. Ironman unlock: full Master campaign.
   * Story gift: first Whistleworks victory grants Artillery Strike.
   * Returns true when this was a first clear.
   */
  private applyProgress(data: ResultData): boolean {
    if (!data.won) return false;
    const before = saveManager.load();
    const firstClear = !before.completedMaps.includes(data.mapId);

    saveManager.update((save) => {
      const prevStars = save.stars[data.mapId] ?? 0;
      if (data.stars > prevStars) save.stars[data.mapId] = data.stars;
      if (firstClear && !save.completedMaps.includes(data.mapId)) {
        save.completedMaps.push(data.mapId);
      }
      const bp = bpForResult(firstClear, data.stars);
      this.lastBp = bp;
      save.bp += bp;

      // Ironman: campaign completed on Master
      if (data.difficulty === 'master') {
        const allDone = MAPS.every((m) => save.completedMaps.includes(m.id));
        if (allDone) save.ironmanUnlocked = true;
      }

      // Story gift: Kestrel's spotter after the gate holds
      if (firstClear && data.mapId === 'whistleworks' && !save.unlockedSpells.includes('artillery')) {
        save.unlockedSpells.push('artillery');
      }
    });
    return firstClear;
  }
}
