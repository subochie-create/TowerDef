import Phaser from 'phaser';
import { saveManager } from './SaveManager';

export interface PlayOptions {
  /** multiplier on the user's sfx volume (0..1) */
  volume?: number;
  /** playback rate (pitch) */
  rate?: number;
  /** minimum ms between plays of the same sound (swarm throttling) */
  throttleMs?: number;
}

/**
 * Thin wrapper over Phaser's sound manager with:
 * - user volume from the save (settings.sfx)
 * - per-sound throttling so kill/shoot spam stays pleasant
 * - safe no-ops when audio is unavailable (autoplay policies etc.)
 */
class AudioManager {
  private sound: Phaser.Sound.BaseSoundManager | null = null;
  private keys = new Set<string>();
  private lastPlayed = new Map<string, number>();
  private sfxVolume = 0.7;

  init(sound: Phaser.Sound.BaseSoundManager, keys: string[]): void {
    this.sound = sound;
    this.keys = new Set(keys);
    this.sfxVolume = saveManager.load().settings.sfx;
  }

  get volume(): number {
    return this.sfxVolume;
  }

  setVolume(v: number): void {
    this.sfxVolume = Math.max(0, Math.min(1, Math.round(v * 10) / 10));
    saveManager.update((d) => {
      d.settings.sfx = this.sfxVolume;
    });
  }

  play(name: string, opts: PlayOptions = {}): void {
    if (!this.sound || !this.keys.has(name) || this.sfxVolume <= 0) return;
    const { volume = 1, rate = 1, throttleMs = 0 } = opts;
    if (throttleMs > 0) {
      const now = performance.now();
      const last = this.lastPlayed.get(name) ?? -Infinity;
      if (now - last < throttleMs) return;
      this.lastPlayed.set(name, now);
    }
    try {
      this.sound.play(name, { volume: this.sfxVolume * volume, rate });
    } catch {
      // Audio blocked (e.g. no user gesture yet) — stay silent, never crash.
    }
  }
}

/** App-wide singleton (init'd from PreloadScene). */
export const audio = new AudioManager();

/** All sfx keys the game expects (must match public/assets/audio/*.wav). */
export const SFX_KEYS = [
  'click',
  'shoot',
  'hit',
  'boom',
  'place',
  'sell',
  'upgrade',
  'leak',
  'wave',
  'cast',
  'victory',
  'defeat',
] as const;
