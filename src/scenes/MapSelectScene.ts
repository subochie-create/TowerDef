import Phaser from 'phaser';
import { drawBlueprintBackground } from '../ui/panel';
import { computeModifiers } from '../core/Balance';
import { DIFFICULTIES, type DifficultyId } from '../core/Difficulty';
import { GAME_W, GAME_H } from '../core/types';
import { MAPS, beatsFor, nodeById } from '../data';
import { saveManager } from '../core/SaveManager';
import { makeButton } from '../ui/Button';

export class MapSelectScene extends Phaser.Scene {
  private difficulty: DifficultyId = 'engineer';
  private badge?: Phaser.GameObjects.Image;

  constructor() {
    super('MapSelectScene');
  }

  create(): void {
    const save = saveManager.load();
    this.difficulty = save.difficulty;

    drawBlueprintBackground(this);
    this.add
      .text(GAME_W / 2, 48, 'CAMPAIGN', {
        fontFamily: 'monospace',
        fontSize: '34px',
        color: '#d9a441',
      })
      .setOrigin(0.5)
      .setDepth(1);

    // difficulty selector: short mode name between the arrows, description
    // on its own line below. (A single "Difficulty: X — description" line was
    // wide enough to run underneath the ◀ ▶ arrows.)
    const diffName = this.add
      .text(GAME_W / 2, 86, '', {
        fontFamily: 'monospace',
        fontSize: '18px',
        color: '#eaf6f6',
      })
      .setOrigin(0.5)
      .setDepth(1);
    const diffDesc = this.add
      .text(GAME_W / 2, 112, '', {
        fontFamily: 'monospace',
        fontSize: '12px',
        color: '#8292b0',
      })
      .setOrigin(0.5)
      .setDepth(1);

    const cycleDifficulty = () => {
      const options: DifficultyId[] = [...(['artificer', 'engineer', 'master'] as DifficultyId[])];
      if (save.ironmanUnlocked) options.push('ironman');
      const i = options.indexOf(this.difficulty);
      this.difficulty = options[(i + 1) % options.length];
      saveManager.update((d) => (d.difficulty = this.difficulty));
      this.renderDifficulty(diffName, diffDesc);
    };

    makeButton(this, GAME_W / 2 - 140, 86, '◀', cycleDifficulty, { width: 40, height: 32, fontSize: 16 });
    makeButton(this, GAME_W / 2 + 140, 86, '▶', cycleDifficulty, { width: 40, height: 32, fontSize: 16 });
    this.renderDifficulty(diffName, diffDesc);

    // map cards (compact: 8 maps fit above the fold)
    const completed = new Set(save.completedMaps);
    MAPS.forEach((map, i) => {
      const prev = i > 0 ? MAPS[i - 1] : null;
      const unlocked = !prev || completed.has(prev.id);
      const y = 126 + i * 68;
      this.renderMapCard(
        map,
        y,
        unlocked,
        save.stars[map.id] ?? 0,
        completed.has(map.id),
        save.endlessBest[map.id] ?? 0,
      );
    });

    // bottom-centre, between the Skill Tree (left) and Back (right) buttons
    this.add
      .text(GAME_W / 2, GAME_H - 24, `Blueprint Points: ${save.bp}`, {
        fontFamily: 'monospace',
        fontSize: '14px',
        color: '#6fc3df',
      })
      .setOrigin(0.5)
      .setDepth(1);

    makeButton(this, GAME_W - 90, GAME_H - 30, 'Back', () => this.scene.start('MainMenuScene'), {
      width: 120,
      height: 36,
      fontSize: 15,
    });

    makeButton(this, 110, GAME_H - 30, 'Skill Tree', () => this.scene.start('SkillTreeScene'), {
      width: 150,
      height: 36,
      fontSize: 15,
      bg: 0x24405a,
    });
  }

  private renderDifficulty(
    name: Phaser.GameObjects.Text,
    desc: Phaser.GameObjects.Text,
  ): void {
    const d = DIFFICULTIES[this.difficulty];
    name.setText(d.label.toUpperCase());
    desc.setText(d.description);
    // brass badge left of the mode name. Scene instances are reused: a badge
    // from a previous create() was destroyed with its scene, and calling
    // setTexture on it threw ("reading 'sys' of undefined") on re-entry —
    // the frozen-canvas-after-abandon crash. Drop dead references first.
    if (this.badge && !this.badge.scene) this.badge = undefined;
    const badgeKey = `ui_difficulty_${this.difficulty}`;
    if (this.textures.exists(badgeKey)) {
      if (!this.badge) {
        this.badge = this.add.image(GAME_W / 2 - 96, 86, badgeKey).setDepth(2);
      } else {
        this.badge.setTexture(badgeKey).setVisible(true);
      }
      this.badge.setScale(28 / 64);
    }
  }

  private renderMapCard(
    map: (typeof MAPS)[number],
    y: number,
    unlocked: boolean,
    stars: number,
    isCompleted: boolean,
    endlessBest: number,
  ): void {
    const w = 900;
    const h = 62;
    const x = GAME_W / 2;

    // thumbnail emblem at the card's left; the text column shifts when present
    const thumbKey = `thumb_${map.id}`;
    const hasThumb = this.textures.exists(thumbKey);
    const embW = hasThumb ? 96 : 0;
    if (hasThumb) {
      this.add
        .image(x - w / 2 + 8 + 43, y + h / 2, thumbKey)
        .setScale(52 / 160)
        .setDepth(2);
    }

    this.add
      .rectangle(x, y + h / 2, w, h, unlocked ? 0x1b2333 : 0x141a26, 1)
      .setStrokeStyle(1, unlocked ? 0x3a4664 : 0x232c40, 1)
      .setDepth(1);

    const starText = '★'.repeat(stars) + '☆'.repeat(3 - stars);
    this.add
      .text(x - w / 2 + 20 + embW, y + 3, `${map.order}. ${map.name}`, {
        fontFamily: 'monospace',
        fontSize: '16px',
        color: unlocked ? '#eaf6f6' : '#4a5878',
      })
      .setOrigin(0, 0)
      .setDepth(2);

    // info line under the name, left column — clear of the button lane
    const infoBits = [
      `Act ${map.act}`,
      map.type === 'fixed' ? 'fixed path' : 'open field',
      `${map.waves.length} waves`,
    ];
    if (isCompleted && endlessBest > 0) infoBits.push(`endless best: ${endlessBest}`);
    this.add
      .text(x - w / 2 + 20 + embW, y + 20, infoBits.join(' · '), {
        fontFamily: 'monospace',
        fontSize: '10px',
        color: '#8292b0',
      })
      .setOrigin(0, 0)
      .setDepth(2);

    this.add
      .text(x - w / 2 + 20 + embW, y + 31, map.description, {
        fontFamily: 'monospace',
        fontSize: '11px',
        color: unlocked ? '#8292b0' : '#3a4664',
        wordWrap: { width: w - 420 - embW },
      })
      .setOrigin(0, 0)
      .setDepth(2);

    this.add
      .text(x + w / 2 - 16, y + 3, starText, {
        fontFamily: 'monospace',
        fontSize: '14px',
        color: '#d9a441',
      })
      .setOrigin(1, 0)
      .setDepth(2);

    if (unlocked) {
      // endless mode unlocks once the map has been cleared
      if (isCompleted) {
        makeButton(this, x + w / 2 - 166, y + h - 21, 'ENDLESS', () => this.startEndless(map.id), {
          width: 96,
          height: 32,
          fontSize: 12,
          bg: 0x3a3560,
        });
      }
      makeButton(this, x + w / 2 - 62, y + h - 21, 'DEFEND', () => this.startMap(map.id), {
        width: 96,
        height: 32,
        fontSize: 12,
        bg: 0x2e4a3a,
      });
    } else {
      this.add
        .text(x + w / 2 - 62, y + h - 21, '🔒 locked', {
          fontFamily: 'monospace',
          fontSize: '12px',
          color: '#4a5878',
        })
        .setOrigin(0.5)
        .setDepth(2);
    }
  }

  private startMap(mapId: string): void {
    const save = saveManager.load();
    const mods = computeModifiers(
      save.tree.map((id) => nodeById.get(id)).filter((n) => n !== undefined),
    );

    // unseen intro beat → interlude first; otherwise straight to battle
    const map = MAPS.find((m) => m.id === mapId);
    const beats = beatsFor(map?.storyKey);
    const intro = beats[0];

    const battleData = {
      mapId,
      difficulty: this.difficulty,
      mods,
      unlockedSpells: save.unlockedSpells,
      // only stories with a dedicated mid beat (3+) have one; beats[1] is the
      // outro on 2-beat stories
      midBeatId: beats.length >= 3 ? beats[1]?.id : undefined,
    };

    if (intro && !save.seenStories.includes(intro.id)) {
      this.scene.start('DialogueScene', {
        beatId: intro.id,
        // new act → cinematic title card before the interlude
        cardTitle: intro.title.startsWith('Act') ? intro.title : undefined,
        nextScene: 'BattleScene',
        nextData: battleData,
      });
      return;
    }
    this.scene.start('BattleScene', battleData);
  }

  /** Endless/survival run on a completed map: no story interlude. */
  private startEndless(mapId: string): void {
    const save = saveManager.load();
    const mods = computeModifiers(
      save.tree.map((id) => nodeById.get(id)).filter((n) => n !== undefined),
    );
    this.scene.start('BattleScene', {
      mapId,
      difficulty: this.difficulty,
      mods,
      unlockedSpells: save.unlockedSpells,
      endless: true,
    });
  }
}
