import Phaser from 'phaser';
import { drawBlueprintBackground, drawBrassFrame } from '../ui/panel';
import { bpForResult, computeModifiers } from '../core/Balance';
import type { DifficultyId } from '../core/Difficulty';
import { GAME_W, GAME_H, type TreeModifiers } from '../core/types';
import { MAPS, beatsFor, mapById, nodeById } from '../data';
import { saveManager } from '../core/SaveManager';
import { makeButton } from '../ui/Button';
import { achievements } from '../core/Achievements';
import { bus } from '../core/bus';
import { showAchievementToast } from '../ui/toast';
import { dailyScore, isBetterDaily, getDaily, type DailyResult } from '../core/Daily';

export interface TowerStat {
  id: string;
  name: string;
  tier: number;
  damage: number;
}

export interface EndlessInfo {
  bestWave: number;
  best: number;
  bp: number;
  newBest: boolean;
}

/** Outcome of recording a daily run: the run, the previous best (if any), and whether this beat it. */
export interface DailyRecord {
  result: DailyResult;
  prev?: DailyResult;
  newBest: boolean;
}

export interface ResultData {
  mapId: string;
  difficulty: DifficultyId;
  won: boolean;
  stars: number;
  leaks: number;
  /** endless/survival run (no campaign stars; personal-best focus) */
  endless?: boolean;
  endlessInfo?: EndlessInfo;
  /** daily-challenge date key (records a local best; no campaign progress) */
  dailyKey?: string;
  /** run summary fields (optional so older callers still typecheck) */
  goldEarned?: number;
  integrity?: number;
  maxIntegrity?: number;
  wavesCleared?: number;
  totalWaves?: number;
  towerStats?: TowerStat[];
}

export class ResultScene extends Phaser.Scene {
  constructor() {
    super('ResultScene');
  }

  create(data: ResultData): void {
    const map = mapById.get(data.mapId)!;

    // toast listener first so the refresh below is heard
    const offToast = bus.on('achievement:unlocked', (e) => showAchievementToast(this, e.id));
    this.events.once('shutdown', offToast);

    this.applyProgress(data);
    // progress just persisted (stars/completions) — credit derived achievements
    achievements.refresh(true);
    const daily = data.dailyKey ? this.recordDaily(data) : null;

    // First victory: play the story outro over the results screen (campaign
    // wins only — a daily win must not consume the campaign outro out of
    // context). ResultScene pauses itself while the overlay is open so its
    // buttons can't fire through the dialogue box.
    if (data.won && !data.endless && !data.dailyKey && map.storyKey) {
      const beats = beatsFor(map.storyKey);
      const outro = beats[beats.length - 1];
      const save = saveManager.load();
      if (outro && outro.id !== beats[0]?.id && !save.seenStories.includes(outro.id)) {
        this.scene.pause();
        this.scene.launch('DialogueScene', {
          beatId: outro.id,
          overlay: true,
          resumeTarget: 'ResultScene',
        });
      }
    }

    drawBlueprintBackground(this);
    drawBrassFrame(this, GAME_W / 2, GAME_H / 2, GAME_W - 28, GAME_H - 28, 1);

    const titleText = data.endless
      ? data.won
        ? 'SURVIVED'
        : 'OVERRUN'
      : data.won
        ? 'VICTORY'
        : 'DEFEAT';
    const title = this.add
      .text(GAME_W / 2, 96, titleText, {
        fontFamily: 'monospace',
        fontSize: '52px',
        color: data.won ? '#6ab04c' : '#eb4d5b',
      })
      .setOrigin(0.5)
      .setDepth(1)
      .setAlpha(0)
      .setScale(1.25);
    this.tweens.add({ targets: title, alpha: 1, scale: 1, duration: 380, ease: 'Cubic.easeOut' });

    const subText = data.dailyKey
      ? `${map.name} — Daily Challenge · ${data.dailyKey}`
      : data.endless
        ? `${map.name} — Endless siege`
        : `${map.name} — ${map.waves.length} waves`;
    const sub = this.add
      .text(GAME_W / 2, 152, subText, {
        fontFamily: 'monospace',
        fontSize: '17px',
        color: '#8292b0',
      })
      .setOrigin(0.5)
      .setDepth(1)
      .setAlpha(0);
    this.tweens.add({ targets: sub, alpha: 1, delay: 200, duration: 300 });

    if (data.dailyKey) {
      this.renderDaily(data, daily!);
    } else if (data.endless) {
      this.renderEndless(data);
    } else if (data.won) {
      this.renderStars(data.stars);
      this.renderBpRollup(data.leaks);
    } else {
      this.add
        .text(GAME_W / 2, 232, 'The line broke. Regroup and try again.', {
          fontFamily: 'monospace',
          fontSize: '17px',
          color: '#8292b0',
        })
        .setOrigin(0.5)
        .setDepth(1);
    }

    // run summary: stat strip + top damage contributors
    this.renderSummary(data, data.endless || data.won || data.dailyKey ? 330 : 300);

    const y = GAME_H - 96;
    // Ironman is one life: the mode's own description promises no retries
    const showRetry = !(data.difficulty === 'ironman' && !data.won);
    if (showRetry) {
      makeButton(this, GAME_W / 2 - 200, y, 'Retry', () => {
        const { mods, unlockedSpells } = this.loadout();
        if (data.dailyKey) {
          const d = getDaily(data.dailyKey);
          this.scene.start('BattleScene', {
            mapId: d.mapId,
            difficulty: d.difficulty,
            challenge: d.mods,
            dailyKey: d.key,
            mods,
            unlockedSpells,
          });
        } else {
          const beats = beatsFor(mapById.get(data.mapId)?.storyKey);
          this.scene.start('BattleScene', {
            mapId: data.mapId,
            difficulty: data.difficulty,
            endless: data.endless,
            mods,
            unlockedSpells,
            // only stories with a dedicated mid beat (3+) have one; beats[1]
            // is the outro on 2-beat stories
            midBeatId: beats.length >= 3 ? beats[1]?.id : undefined,
          });
        }
      }, { width: 150, height: 46, fontSize: 18 });
    } else {
      // note sits above the button row: at row height it collided with the
      // re-centred Map Select button
      this.add
        .text(GAME_W / 2, y - 44, 'Ironman: no retries', {
          fontFamily: 'monospace',
          fontSize: '13px',
          color: '#5a6884',
        })
        .setOrigin(0.5)
        .setDepth(1);
    }
    makeButton(this, GAME_W / 2 + (showRetry ? 0 : -100), y, 'Map Select', () => {
      this.scene.start('MapSelectScene');
    }, { width: 170, height: 46, fontSize: 18 });
    makeButton(this, GAME_W / 2 + (showRetry ? 200 : 100), y, 'Main Menu', () => {
      this.scene.start('MainMenuScene');
    }, { width: 170, height: 46, fontSize: 18 });
  }

  /** The player's current build, re-armed for retries (daily + campaign). */
  private loadout(): { mods: TreeModifiers; unlockedSpells: string[] } {
    const save = saveManager.load();
    const mods = computeModifiers(
      save.tree.map((id) => nodeById.get(id)).filter((n) => n !== undefined),
    );
    return { mods, unlockedSpells: save.unlockedSpells };
  }

  private lastBp = 0;

  /** Stars pop in one by one; earned ones get a shine sweep afterwards. */
  private renderStars(stars: number): void {
    for (let i = 0; i < 3; i++) {
      const earned = i < stars;
      const star = this.add
        .text(GAME_W / 2 + (i - 1) * 70, 214, earned ? '★' : '☆', {
          fontFamily: 'monospace',
          fontSize: '42px',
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
      .rectangle(GAME_W / 2 - 150, 214, 30, 110, 0xffffff, 0)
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
      .text(GAME_W / 2, 272, `Leaks: ${leaks}   ·   Blueprint Points: +0`, {
        fontFamily: 'monospace',
        fontSize: '16px',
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

  /** Endless banner: waves reached, personal best, and BP earned. */
  private renderEndless(data: ResultData): void {
    const info = data.endlessInfo;
    const reached = info?.bestWave ?? data.wavesCleared ?? 0;
    const best = info?.best ?? reached;
    const bp = info?.bp ?? 0;

    const big = this.add
      .text(GAME_W / 2, 214, `WAVE ${reached}`, {
        fontFamily: 'monospace',
        fontSize: '40px',
        color: '#d9a441',
      })
      .setOrigin(0.5)
      .setDepth(1)
      .setAlpha(0)
      .setScale(0.8);
    this.tweens.add({ targets: big, alpha: 1, scale: 1, delay: 300, duration: 360, ease: 'Back.easeOut' });

    this.add
      .text(GAME_W / 2, 258, `Personal best: wave ${best}`, {
        fontFamily: 'monospace',
        fontSize: '16px',
        color: info?.newBest ? '#6ab04c' : '#8292b0',
      })
      .setOrigin(0.5)
      .setDepth(1);

    if (info?.newBest) {
      this.add
        .text(GAME_W / 2, 282, 'NEW RECORD', {
          fontFamily: 'monospace',
          fontSize: '15px',
          color: '#6ab04c',
        })
        .setOrigin(0.5)
        .setDepth(1);
    }

    if (bp > 0) {
      this.add
        .text(GAME_W / 2, info?.newBest ? 306 : 282, `Blueprint Points: +${bp}`, {
          fontFamily: 'monospace',
          fontSize: '15px',
          color: '#6fc3df',
        })
        .setOrigin(0.5)
        .setDepth(1);
    }
  }

  /** Persist this daily run when it beats the stored best for its date key. */
  private recordDaily(data: ResultData): DailyRecord {
    const key = data.dailyKey!;
    const base: Omit<DailyResult, 'score'> = {
      won: data.won,
      leaks: data.leaks,
      stars: data.won ? data.stars : 0,
      wavesCleared: data.wavesCleared ?? 0,
    };
    const result: DailyResult = { ...base, score: dailyScore(base) };
    const prev = saveManager.load().dailyBest?.[key];
    const newBest = isBetterDaily(result, prev);
    if (newBest) {
      saveManager.update((save) => {
        save.dailyBest[key] = result;
      });
    }
    return { result, prev, newBest };
  }

  /** Daily banner: run score, record badge (or today's best), modifier recap. */
  private renderDaily(data: ResultData, rec: DailyRecord): void {
    const { result, prev, newBest } = rec;

    const big = this.add
      .text(GAME_W / 2, 214, `SCORE ${result.score}`, {
        fontFamily: 'monospace',
        fontSize: '40px',
        color: '#d9a441',
      })
      .setOrigin(0.5)
      .setDepth(1)
      .setAlpha(0)
      .setScale(0.8);
    this.tweens.add({ targets: big, alpha: 1, scale: 1, delay: 300, duration: 360, ease: 'Back.easeOut' });

    if (newBest) {
      this.add
        .text(GAME_W / 2, 258, prev ? 'NEW RECORD' : 'FIRST RECORD', {
          fontFamily: 'monospace',
          fontSize: '16px',
          color: '#6ab04c',
        })
        .setOrigin(0.5)
        .setDepth(1);
    } else if (prev) {
      this.add
        .text(GAME_W / 2, 258, `Today's best: ${prev.score}`, {
          fontFamily: 'monospace',
          fontSize: '16px',
          color: '#8292b0',
        })
        .setOrigin(0.5)
        .setDepth(1);
    }

    // reminder of the handicaps in play (also on the briefing screen)
    const challenge = getDaily(data.dailyKey!);
    this.add
      .text(GAME_W / 2, 284, challenge.modifiers.map((m) => m.name).join('  ·  '), {
        fontFamily: 'monospace',
        fontSize: '13px',
        color: '#5ad6ab',
      })
      .setOrigin(0.5)
      .setDepth(1);
  }

  /** Stat strip + top damage contributors, faded in as a block. */
  private renderSummary(data: ResultData, topY: number): void {
    const panelW = 760;
    const panelH = 210;
    const cx = GAME_W / 2;
    const cy = topY + panelH / 2;
    const frame = this.add
      .rectangle(cx, cy, panelW, panelH, 0x141a26, 0.72)
      .setStrokeStyle(1, 0x4a5878, 1)
      .setDepth(1)
      .setAlpha(0);
    this.tweens.add({ targets: frame, alpha: 1, delay: 500, duration: 300 });

    // ---- stat strip: 4 equal cells across the top of the panel
    const waves = data.wavesCleared ?? 0;
    const totalWaves = data.totalWaves ?? 0;
    const integrity = data.integrity ?? 0;
    const maxIntegrity = data.maxIntegrity ?? 0;
    const stats: { label: string; value: string; color: string }[] = [
      {
        label: 'WAVES',
        value: totalWaves ? `${waves}/${totalWaves}` : `${waves}`,
        color: '#eaf6f6',
      },
      { label: 'LEAKS', value: `${data.leaks}`, color: data.leaks ? '#eb4d5b' : '#6ab04c' },
      { label: 'GOLD EARNED', value: `${data.goldEarned ?? 0}`, color: '#ffd369' },
      {
        label: 'INTEGRITY',
        value: maxIntegrity ? `${integrity}/${maxIntegrity}` : `${integrity}`,
        color: '#6fc3df',
      },
    ];
    const cellW = panelW / stats.length;
    stats.forEach((s, i) => {
      const x = cx - panelW / 2 + cellW * (i + 0.5);
      this.add
        .text(x, topY + 34, s.value, {
          fontFamily: 'monospace',
          fontSize: '26px',
          color: s.color,
        })
        .setOrigin(0.5)
        .setDepth(2)
        .setAlpha(0);
      this.add
        .text(x, topY + 60, s.label, {
          fontFamily: 'monospace',
          fontSize: '11px',
          color: '#8292b0',
        })
        .setOrigin(0.5)
        .setDepth(2)
        .setAlpha(0);
    });

    // ---- top damage contributors (up to 3)
    const towers = [...(data.towerStats ?? [])].sort((a, b) => b.damage - a.damage).slice(0, 3);
    const totalDmg = towers.reduce((sum, t) => sum + t.damage, 0);
    this.add
      .text(cx - panelW / 2 + 24, topY + 92, 'TOP CONTRIBUTERS', {
        fontFamily: 'monospace',
        fontSize: '12px',
        color: '#d9a441',
      })
      .setOrigin(0, 0.5)
      .setDepth(2);

    if (towers.length === 0 || totalDmg <= 0) {
      this.add
        .text(cx, topY + 150, 'No towers fired.', {
          fontFamily: 'monospace',
          fontSize: '14px',
          color: '#4a5878',
        })
        .setOrigin(0.5)
        .setDepth(2);
    } else {
      const barX = cx - panelW / 2 + 210;
      const barW = panelW - 260;
      towers.forEach((t, i) => {
        const y = topY + 122 + i * 30;
        const frac = totalDmg > 0 ? t.damage / totalDmg : 0;
        this.add
          .text(cx - panelW / 2 + 24, y, `${t.name} T${t.tier + 1}`, {
            fontFamily: 'monospace',
            fontSize: '13px',
            color: '#eaf6f6',
          })
          .setOrigin(0, 0.5)
          .setDepth(2);
        // track + fill
        this.add
          .rectangle(barX + barW / 2, y, barW, 12, 0x0e131d, 1)
          .setDepth(2);
        const fill = this.add
          .rectangle(barX, y, Math.max(2, barW * frac), 12, 0xd9a441, 0.9)
          .setOrigin(0, 0.5)
          .setDepth(2)
          .setScale(1, 1);
        this.tweens.add({
          targets: fill,
          scaleX: { from: 0, to: 1 },
          duration: 420,
          delay: 620 + i * 120,
          ease: 'Cubic.easeOut',
        });
        this.add
          .text(barX + barW + 12, y, `${t.damage}`, {
            fontFamily: 'monospace',
            fontSize: '12px',
            color: '#8292b0',
          })
          .setOrigin(0, 0.5)
          .setDepth(2);
      });
    }
  }

  /**
   * Persist stars/BP/completion. Ironman unlock: any single map won on
   * Master after the campaign is complete (completedMaps is not
   * difficulty-tagged — see SaveManager.ironmanUnlocked).
   * Story gift: first Whistleworks victory grants Artillery Strike.
   * Returns true when this was a first clear.
   */
  private applyProgress(data: ResultData): boolean {
    // daily + endless runs persist their own records; no campaign
    // stars, completions, or BP here.
    if (data.dailyKey) return false;
    // endless runs persist their own best/BP in BattleScene.endGame; no
    // campaign stars, completions, or BP here.
    if (data.endless) return false;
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

      // Ironman: any map won on Master once the campaign is complete
      // (completedMaps is not difficulty-tagged — a mixed-difficulty
      // completion + one Master win unlocks; reworded doc, review R8)
      if (data.difficulty === 'master') {
        const allDone = MAPS.every((m) => save.completedMaps.includes(m.id));
        if (allDone) save.ironmanUnlocked = true;
      }

      // Story gift: Kestrel's spotter after the gate holds
      if (firstClear && data.mapId === 'whistleworks' && !save.unlockedSpells.includes('artillery')) {
        save.unlockedSpells.push('artillery');
      }
    });

    // Lore discoveries (campaign only): the city itself, and the Baron's
    // fortress once it finally falls.
    bus.emit('codex:unlock', { entryId: 'lore-brasshold' });
    if (data.mapId === 'bastion') bus.emit('codex:unlock', { entryId: 'lore-bastion' });
    return firstClear;
  }
}