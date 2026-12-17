import Phaser from 'phaser';
import { bus } from '../core/bus';
import type { DialogueLine } from '../core/types';
import { beatById, codexIdForSpeaker } from '../data';
import { saveManager } from '../core/SaveManager';
import { DialogueBox } from '../ui/DialogueBox';

export interface DialogueSceneData {
  /** story beat id (lines come from data) */
  beatId?: string;
  /** explicit lines (overrides beatId) */
  lines?: DialogueLine[];
  title?: string;
  /** beat ids to mark as seen when the dialogue opens */
  markSeen?: string[];
  /** true → resume the paused BattleScene when finished */
  resume?: boolean;
  /** true → just close when finished (scene underneath keeps running) */
  overlay?: boolean;
  /** otherwise: scene to start when finished, with optional data */
  nextScene?: string;
  nextData?: Record<string, unknown>;
}

/**
 * Generic dialogue overlay:
 * - pre-battle interlude (nextScene = BattleScene)
 * - mid-battle beat (resume = true, battle paused underneath)
 * - post-battle outro (nextScene = ResultScene)
 */
export class DialogueScene extends Phaser.Scene {
  private box?: DialogueBox;

  constructor() {
    super('DialogueScene');
  }

  create(data: DialogueSceneData): void {
    // translucent when a battle is paused underneath, opaque otherwise
    this.add
      .rectangle(640, 360, 1280, 720, 0x000000, data.resume ? 0.45 : 0.92)
      .setDepth(119);

    const beat = data.beatId ? beatById(data.beatId) : undefined;
    const lines = data.lines ?? beat?.lines ?? [];
    if (lines.length === 0) {
      this.finish(data);
      return;
    }

    // mark beats seen + unlock character codex entries
    const seen = new Set(data.markSeen ?? (data.beatId ? [data.beatId] : []));
    if (seen.size > 0 || data.beatId) {
      saveManager.update((save) => {
        for (const id of seen) {
          if (!save.seenStories.includes(id)) save.seenStories.push(id);
        }
      });
    }
    for (const line of lines) {
      const entryId = codexIdForSpeaker(line.speaker);
      if (entryId) bus.emit('codex:unlock', { entryId });
    }

    this.box = new DialogueBox(this, {
      title: data.title ?? beat?.title,
      lines,
      onDone: () => this.finish(data),
    });
  }

  private finish(data: DialogueSceneData): void {
    this.box?.destroy();
    this.box = undefined;
    if (data.overlay) {
      this.scene.stop();
    } else if (data.resume) {
      this.scene.stop();
      this.scene.resume('BattleScene');
    } else if (data.nextScene) {
      this.scene.start(data.nextScene, data.nextData ?? {});
    } else {
      this.scene.start('MainMenuScene');
    }
  }
}
