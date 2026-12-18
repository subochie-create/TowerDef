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

/** All sfx keys the game expects (must match public/assets/audio/*.wav). */
export const SFX_KEYS = [
  'click',
  'hit',
  'boom',
  'fire_rivet',
  'fire_cannon',
  'fire_arc',
  'fire_cryo',
  'fire_chem',
  'fire_longbarrel',
  'fire_flak',
  'boss',
  'place',
  'sell',
  'upgrade',
  'leak',
  'wave',
  'cast',
  'victory',
  'defeat',
] as const;

/** Music keys — one loop per campaign act (scripts/gen-music.mjs). */
export const MUSIC_KEYS = ['music_act1', 'music_act2', 'music_act3', 'music_act4', 'music_act5'] as const;

/**
 * Thin wrapper over Phaser's sound manager with:
 * - user volumes from the save (settings.sfx / settings.music)
 * - per-sound throttling so kill/shoot spam stays pleasant
 * - looping music track with volume controls
 * - safe no-ops when audio is unavailable (autoplay policies etc.)
 */
class AudioManager {
  private sound: Phaser.Sound.BaseSoundManager | null = null;
  private keys = new Set<string>();
  private musicKeys = new Set<string>();
  private lastPlayed = new Map<string, number>();
  private musicKey: string = MUSIC_KEYS[0];
  private sfxVolume = 0.7;
  private musicVolume = 0.5;

  init(sound: Phaser.Sound.BaseSoundManager, keys: string[], musicKeys: string[] = []): void {
    this.sound = sound;
    this.keys = new Set(keys);
    this.musicKeys = new Set(musicKeys);
    const settings = saveManager.load().settings;
    this.sfxVolume = settings.sfx;
    this.musicVolume = settings.music;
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

  get musicVolumeCurrent(): number {
    return this.musicVolume;
  }

  setMusicVolume(v: number): void {
    this.musicVolume = Math.max(0, Math.min(1, Math.round(v * 10) / 10));
    saveManager.update((d) => {
      d.settings.music = this.musicVolume;
    });
    // Restart the loop at the new volume (stopAll also cuts in-flight sfx —
    // acceptable while the player is fiddling with a slider in Settings).
    if (!this.sound) return;
    this.sound.stopAll();
    if (this.musicVolume > 0 && this.musicKeys.has(this.musicKey)) {
      this.sound.play(this.musicKey, { loop: true, volume: this.musicVolume });
    }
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

  /** Start the looping music track (call from a user gesture for autoplay policies). */
  startMusic(key: string = MUSIC_KEYS[0]): void {
    if (!this.sound || !this.musicKeys.has(key) || this.musicVolume <= 0) return;
    if (this.sound.isPlaying(key)) return;
    this.musicKey = key;
    try {
      this.sound.play(key, { loop: true, volume: this.musicVolume });
    } catch {
      // Blocked until first gesture — the caller retries on the next one.
    }
  }

  /** Switch the looping track (per-act music); no-op when already playing. */
  playMusic(key: string): void {
    if (!this.sound || !this.musicKeys.has(key) || this.musicVolume <= 0) return;
    if (this.musicKey === key && this.sound.isPlaying(key)) return;
    try {
      this.sound.stopByKey(this.musicKey);
    } catch {
      // never crash on blocked audio
    }
    this.startMusic(key);
  }
}

/** App-wide singleton (init'd from PreloadScene). */
export const audio = new AudioManager();
