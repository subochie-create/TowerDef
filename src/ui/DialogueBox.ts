import Phaser from 'phaser';
import type { DialogueLine } from '../core/types';
import { drawBrassFrame } from './panel';

const SPEAKER_COLORS: Record<string, string> = {
  'Wren Halloway': '#4ecca3',
  'Gideon Marlowe': '#d9a441',
  Kestrel: '#6fc3df',
  'Baron Aldric Thorne': '#eb4d5b',
  Cogsworth: '#9b6fc3',
};

export function speakerColor(speaker: string): string {
  return SPEAKER_COLORS[speaker] ?? '#eaf6f6';
}

export interface DialogueBoxOptions {
  title?: string;
  lines: DialogueLine[];
  onDone: () => void;
}

/**
 * Bottom-anchored dialogue box: title bar, speaker portrait chip, wrapped
 * text, advance indicator. Click / SPACE / ENTER advances; last line closes.
 */
export class DialogueBox {
  private readonly objects: Phaser.GameObjects.GameObject[] = [];
  private index = 0;
  private finished = false;

  private readonly bg: Phaser.GameObjects.Rectangle;
  private readonly frame: Phaser.GameObjects.Graphics;
  private readonly titleText: Phaser.GameObjects.Text;
  private readonly portrait: Phaser.GameObjects.Rectangle;
  private readonly portraitFrame: Phaser.GameObjects.Graphics;
  private readonly speakerText: Phaser.GameObjects.Text;
  private readonly bodyText: Phaser.GameObjects.Text;
  private readonly hint: Phaser.GameObjects.Text;

  constructor(private scene: Phaser.Scene, private opts: DialogueBoxOptions) {
    const boxH = 170;
    const boxY = 720 - boxH / 2;

    this.bg = scene.add
      .rectangle(640, boxY, 1180, boxH, 0x11151f, 0.97)
      .setDepth(120);
    this.frame = drawBrassFrame(scene, 640, boxY, 1180, boxH, 120);

    this.titleText = scene.add
      .text(640, 720 - boxH - 22, opts.title ?? '', {
        fontFamily: 'monospace',
        fontSize: '18px',
        color: '#d9a441',
      })
      .setOrigin(0.5)
      .setDepth(120);

    this.portrait = scene.add
      .rectangle(110, boxY - 20, 56, 56, 0x2a3550, 1)
      .setDepth(121);
    this.portraitFrame = drawBrassFrame(scene, 110, boxY - 20, 60, 60, 121, { rivets: false });

    this.speakerText = scene.add
      .text(160, boxY - 52, '', {
        fontFamily: 'monospace',
        fontSize: '16px',
        color: '#eaf6f6',
      })
      .setOrigin(0, 0.5)
      .setDepth(121);

    this.bodyText = scene.add
      .text(160, boxY - 14, '', {
        fontFamily: 'monospace',
        fontSize: '15px',
        color: '#cfd8e6',
        wordWrap: { width: 1000 },
        lineSpacing: 5,
      })
      .setOrigin(0, 0)
      .setDepth(121);

    this.hint = scene.add
      .text(1180, 720 - 18, '▼ click / space', {
        fontFamily: 'monospace',
        fontSize: '12px',
        color: '#4a5878',
      })
      .setOrigin(1, 1)
      .setDepth(121);

    this.objects.push(
      this.bg,
      this.frame,
      this.titleText,
      this.portrait,
      this.portraitFrame,
      this.speakerText,
      this.bodyText,
      this.hint,
    );

    scene.input.on('pointerdown', this.advance, this);
    scene.input.keyboard?.on('keydown-SPACE', this.advance, this);
    scene.input.keyboard?.on('keydown-ENTER', this.advance, this);

    this.render();
  }

  private render(): void {
    const line = this.opts.lines[this.index];
    if (!line) {
      this.close();
      return;
    }
    this.portrait.setFillStyle(
      Phaser.Display.Color.HexStringToColor(speakerColor(line.speaker)).color,
      0.35,
    );
    this.speakerText.setText(line.speaker).setColor(speakerColor(line.speaker));
    this.bodyText.setText(line.text);
    this.hint.setText(this.index === this.opts.lines.length - 1 ? '▼ close' : '▼ click / space');
  }

  private advance(): void {
    if (this.finished) return;
    this.index++;
    if (this.index >= this.opts.lines.length) {
      this.close();
    } else {
      this.render();
    }
  }

  private close(): void {
    if (this.finished) return;
    this.finished = true;
    this.scene.input.off('pointerdown', this.advance, this);
    this.scene.input.keyboard?.off('keydown-SPACE', this.advance, this);
    this.scene.input.keyboard?.off('keydown-ENTER', this.advance, this);
    this.opts.onDone();
  }

  destroy(): void {
    this.finished = true;
    this.scene.input.off('pointerdown', this.advance, this);
    this.scene.input.keyboard?.off('keydown-SPACE', this.advance, this);
    this.scene.input.keyboard?.off('keydown-ENTER', this.advance, this);
    for (const o of this.objects) o.destroy();
  }
}
