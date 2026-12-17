import Phaser from 'phaser';
import { bpForResult } from '../core/Balance';
import type { DifficultyId } from '../core/Difficulty';
import { GAME_W, GAME_H } from '../core/types';
import { MAPS, beatsFor, mapById } from '../data';
import { saveManager } from '../core/SaveManager';
import { makeButton } from '../ui/Button';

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

    this.add.rectangle(GAME_W / 2, GAME_H / 2, GAME_W, GAME_H, 0x0f1626).setDepth(0);

    this.add
      .text(GAME_W / 2, 130, data.won ? 'VICTORY' : 'DEFEAT', {
        fontFamily: 'monospace',
        fontSize: '56px',
        color: data.won ? '#6ab04c' : '#eb4d5b',
      })
      .setOrigin(0.5)
      .setDepth(1);

    this.add
      .text(GAME_W / 2, 195, `${map.name} — ${map.waves.length} waves`, {
        fontFamily: 'monospace',
        fontSize: '18px',
        color: '#8292b0',
      })
      .setOrigin(0.5)
      .setDepth(1);

    if (data.won) {
      const starText = '★'.repeat(data.stars) + '☆'.repeat(3 - data.stars);
      this.add
        .text(GAME_W / 2, 260, starText, {
          fontFamily: 'monospace',
          fontSize: '44px',
          color: '#d9a441',
        })
        .setOrigin(0.5)
        .setDepth(1);
      this.add
        .text(GAME_W / 2, 320, `Leaks: ${data.leaks}   ·   Blueprint Points: +${data.stars > 0 ? this.lastBp : 0}`, {
          fontFamily: 'monospace',
          fontSize: '17px',
          color: '#6fc3df',
        })
        .setOrigin(0.5)
        .setDepth(1);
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
