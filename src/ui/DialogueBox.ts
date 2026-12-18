import Phaser from 'phaser';
import type { DialogueLine } from '../core/types';
import { PORTRAIT_KEYS } from '../art/config';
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

const TYPE_MS = 16; // one character per tick (~60 chars/s)

/**
 * Bottom-anchored dialogue box: brass frame, procedural speaker portrait,
 * typewriter text, spotlight wash. Click / SPACE / ENTER finishes the
 * current line first, then advances; the last line closes the box.
 */
export class DialogueBox {
  private readonly objects: Phaser.GameObjects.GameObject[] = [];
  private index = 0;
  private finished = false;

  private readonly bg?: Phaser.GameObjects.Rectangle;
  private readonly frame?: Phaser.GameObjects.Graphics | Phaser.GameObjects.NineSlice;
  private readonly spot: Phaser.GameObjects.Graphics;
  private readonly titleText: Phaser.GameObjects.Text;
  private readonly portrait: Phaser.GameObjects.Rectangle;
  private readonly portraitFrame: Phaser.GameObjects.GameObject;
  private readonly portraitArt: Phaser.GameObjects.Graphics;
  private readonly portraitImg?: Phaser.GameObjects.Image;
  private readonly speakerText: Phaser.GameObjects.Text;
  private readonly bodyText: Phaser.GameObjects.Text;
  private readonly hint: Phaser.GameObjects.Text;

  /** typewriter state */
  private readonly boxY: number;
  /** portrait centre — differs between plate and box layouts */
  private readonly px: number;
  private readonly py: number;
  private fullText = '';
  private shown = 0;
  private typing = false;
  private typeTimer?: Phaser.Time.TimerEvent;

  constructor(private scene: Phaser.Scene, private opts: DialogueBoxOptions) {
    const boxH = 170;
    this.boxY = 720 - boxH / 2;

    // plate mode: the generated dialogue skin (960x320) sits bottom-anchored
    // at its natural size and provides frame + backdrop itself; the thin
    // procedural box below stays as the fallback when the texture is absent
    const hasSkin = scene.textures.exists('ui_dialogue');
    this.px = hasSkin ? 250 : 110;
    this.py = hasSkin ? 595 : this.boxY - 20;

    if (!hasSkin) {
      this.bg = scene.add
        .rectangle(640, this.boxY, 1180, boxH, 0x11151f, 0.97)
        .setDepth(120);
      this.frame = drawBrassFrame(scene, 640, this.boxY, 1180, boxH, 120);
    } else {
      this.objects.push(scene.add.image(640, 560, 'ui_dialogue').setDepth(120));
    }

    // soft spotlight wash tinted by the current speaker (over the skin in
    // plate mode, around the box edges otherwise)
    this.spot = scene.add.graphics().setDepth(hasSkin ? 120 : 119);

    this.titleText = scene.add
      .text(640, hasSkin ? 386 : 720 - boxH - 22, opts.title ?? '', {
        fontFamily: 'monospace',
        fontSize: '18px',
        color: '#d9a441',
      })
      .setOrigin(0.5)
      .setDepth(120);

    this.portrait = scene.add
      .rectangle(this.px, this.py, 56, 56, 0x0c0f16, 1)
      .setDepth(121);
    if (scene.textures.exists('ui_portrait_frame')) {
      // painted frame designed around the 112px portrait chip (60px chip here)
      this.portraitFrame = scene.add
        .image(this.px, this.py, 'ui_portrait_frame')
        .setScale(60 / 112)
        .setDepth(121);
    } else {
      this.portraitFrame = drawBrassFrame(scene, this.px, this.py, 60, 60, 121, {
        rivets: false,
      });
    }
    this.portraitArt = scene.add.graphics().setDepth(121);
    // painted portrait from the generated pack when available
    const firstKey = PORTRAIT_KEYS[this.opts.lines[0]?.speaker ?? ''];
    if (firstKey && scene.textures.exists(firstKey)) {
      this.portraitImg = scene.add
        .image(this.px, this.py, firstKey)
        .setDepth(121)
        .setScale(0.5);
    }

    this.speakerText = scene.add
      .text(hasSkin ? 300 : 160, hasSkin ? 545 : this.boxY - 52, '', {
        fontFamily: 'monospace',
        fontSize: '16px',
        color: '#eaf6f6',
      })
      .setOrigin(0, 0.5)
      .setDepth(121);

    this.bodyText = scene.add
      .text(hasSkin ? 300 : 160, hasSkin ? 568 : this.boxY - 14, '', {
        fontFamily: 'monospace',
        fontSize: '15px',
        color: '#cfd8e6',
        wordWrap: { width: hasSkin ? 760 : 1000 },
        lineSpacing: 5,
      })
      .setOrigin(0, 0)
      .setDepth(121);

    this.hint = scene.add
      .text(hasSkin ? 1080 : 1180, hasSkin ? 686 : 720 - 18, '▼ …', {
        fontFamily: 'monospace',
        fontSize: '12px',
        color: '#66759a',
      })
      .setOrigin(1, 1)
      .setDepth(121);

    this.objects.push(
      this.spot,
      this.titleText,
      this.portrait,
      this.portraitFrame,
      this.portraitArt,
      this.speakerText,
      this.bodyText,
      this.hint,
    );
    if (this.bg) this.objects.push(this.bg);
    if (this.frame) this.objects.push(this.frame);
    if (this.portraitImg) this.objects.push(this.portraitImg);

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
    const color = Phaser.Display.Color.HexStringToColor(speakerColor(line.speaker)).color;
    const portraitKey = PORTRAIT_KEYS[line.speaker];
    const hasPortrait = !!portraitKey && this.scene.textures.exists(portraitKey);
    if (this.portraitImg) {
      this.portraitImg.setVisible(hasPortrait);
      if (hasPortrait) this.portraitImg.setTexture(portraitKey);
    }
    this.portrait.setVisible(!hasPortrait);
    this.portraitArt.setVisible(!hasPortrait);
    if (!hasPortrait) this.drawPortrait(line.speaker, color);
    this.drawSpotlight(color);
    this.speakerText.setText(line.speaker).setColor(speakerColor(line.speaker));

    // typewriter
    this.stopTyping();
    this.fullText = line.text;
    this.shown = 0;
    this.typing = true;
    this.bodyText.setText('');
    this.hint.setText('▼ …');
    this.typeTimer = this.scene.time.addEvent({
      delay: TYPE_MS,
      loop: true,
      callback: () => {
        this.shown++;
        if (this.shown >= this.fullText.length) this.finishTyping();
        this.bodyText.setText(this.fullText.slice(0, this.shown));
      },
    });
  }

  private finishTyping(): void {
    this.typing = false;
    this.stopTyping();
    this.shown = this.fullText.length;
    this.bodyText.setText(this.fullText);
    this.hint.setText(this.index === this.opts.lines.length - 1 ? '▼ close' : '▼ click / space');
  }

  private stopTyping(): void {
    this.typeTimer?.remove();
    this.typeTimer = undefined;
  }

  /** Goggled-silhouette portrait, varied per character. */
  private drawPortrait(speaker: string, color: number): void {
    const g = this.portraitArt;
    g.clear();
    const x = this.px;
    const y = this.py;
    const dark = 0x05070c;
    const trim = 0x1a2233;

    // shoulders + head
    g.fillStyle(dark, 1);
    g.fillEllipse(x, y + 24, 46, 26);
    if (speaker === 'Cogsworth') g.fillRect(x - 12, y - 14, 24, 26);
    else g.fillCircle(x, y - 2, 13);

    // headwear
    switch (speaker) {
      case 'Wren Halloway': // flat cap
        g.fillStyle(trim, 1).fillRect(x - 13, y - 13, 26, 6);
        break;
      case 'Gideon Marlowe': // bowler
        g.fillStyle(trim, 1).fillRect(x - 15, y - 12, 30, 4).fillRect(x - 9, y - 20, 18, 9);
        break;
      case 'Kestrel': // aviator hood
        g.lineStyle(3, trim, 1).strokeCircle(x, y - 3, 15);
        break;
      case 'Baron Aldric Thorne': // high collar
        g.fillStyle(trim, 1);
        g.fillTriangle(x - 14, y + 12, x - 4, y + 12, x - 9, y + 2);
        g.fillTriangle(x + 14, y + 12, x + 4, y + 12, x + 9, y + 2);
        break;
      case 'Cogsworth': // antenna
        g.lineStyle(2, trim, 1).lineBetween(x, y - 14, x, y - 22);
        g.fillStyle(color, 1).fillCircle(x, y - 23, 2.5);
        break;
    }

    // optics in the speaker color
    if (speaker === 'Baron Aldric Thorne') {
      g.fillStyle(color, 0.95).fillCircle(x + 6, y - 4, 4);
      g.lineStyle(1, 0xd9a441, 0.9).strokeCircle(x + 6, y - 4, 5);
      g.lineStyle(1, 0xd9a441, 0.6).lineBetween(x + 6, y + 1, x + 10, y + 10);
    } else if (speaker === 'Cogsworth') {
      g.fillStyle(color, 0.95).fillRect(x - 9, y - 6, 18, 5);
    } else {
      g.fillStyle(color, 0.95).fillCircle(x - 5, y - 4, 3.5).fillCircle(x + 5, y - 4, 3.5);
      g.lineStyle(1, 0xd9a441, 0.8)
        .strokeCircle(x - 5, y - 4, 4.5)
        .strokeCircle(x + 5, y - 4, 4.5);
    }
  }

  private drawSpotlight(color: number): void {
    const g = this.spot;
    g.clear();
    const x = this.px;
    const y = this.py;
    for (let i = 5; i >= 1; i--) {
      g.fillStyle(color, 0.03);
      g.fillCircle(x, y, 18 + i * 16);
    }
  }

  private advance(): void {
    if (this.finished) return;
    if (this.typing) {
      this.finishTyping(); // first click completes the line
      return;
    }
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
    this.stopTyping();
    this.scene.input.off('pointerdown', this.advance, this);
    this.scene.input.keyboard?.off('keydown-SPACE', this.advance, this);
    this.scene.input.keyboard?.off('keydown-ENTER', this.advance, this);
    this.opts.onDone();
  }

  destroy(): void {
    this.finished = true;
    this.stopTyping();
    this.scene.input.off('pointerdown', this.advance, this);
    this.scene.input.keyboard?.off('keydown-SPACE', this.advance, this);
    this.scene.input.keyboard?.off('keydown-ENTER', this.advance, this);
    for (const o of this.objects) o.destroy();
  }
}