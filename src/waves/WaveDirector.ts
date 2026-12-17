import type { WaveDef } from '../core/types';

export interface PendingSpawn {
  enemyId: string;
  /** path index (fixed maps) or entry cell index (open maps) */
  entryIndex: number;
  /** seconds after wave start */
  at: number;
}

export type WaveState = 'pre' | 'spawning' | 'active' | 'intermission' | 'done';

/**
 * Data-driven wave scheduler. BattleScene asks for due spawns each
 * frame and tells the director when the field is clear.
 */
export class WaveDirector {
  readonly waves: WaveDef[];
  waveIndex = -1;
  state: WaveState = 'pre';

  private pending: PendingSpawn[] = [];
  private clock = 0;
  private entryCursor = 0;
  private intermissionTimer = 0;

  constructor(
    waves: WaveDef[],
    private entryCount: number,
  ) {
    this.waves = waves;
  }

  get totalWaves(): number {
    return this.waves.length;
  }

  get currentWave(): WaveDef | null {
    return this.waveIndex >= 0 && this.waveIndex < this.waves.length
      ? this.waves[this.waveIndex]
      : null;
  }

  get fieldClear(): boolean {
    return this.pending.length === 0;
  }

  /** Seconds until the next pending spawn (null when nothing is queued). */
  get nextSpawnIn(): number | null {
    if (this.state !== 'spawning' || this.pending.length === 0) return null;
    return Math.max(0, this.pending[0].at - this.clock);
  }

  /** Queue the next wave. False when the campaign wave list is exhausted. */
  startNextWave(): boolean {
    if (this.waveIndex + 1 >= this.waves.length) {
      this.state = 'done';
      return false;
    }
    this.waveIndex++;
    this.clock = 0;
    this.pending = [];

    const wave = this.waves[this.waveIndex];
    for (const group of wave.groups) {
      for (let i = 0; i < group.count; i++) {
        this.pending.push({
          enemyId: group.enemy,
          entryIndex: (group.pathIndex ?? this.entryCursor++) % Math.max(1, this.entryCount),
          at: group.delay + i * group.interval,
        });
      }
    }
    this.pending.sort((a, b) => a.at - b.at);
    this.state = 'spawning';
    return true;
  }

  /** Advance the wave clock; returns spawns that are due now. */
  update(dt: number): PendingSpawn[] {
    if (this.state === 'spawning' || this.state === 'active') this.clock += dt;
    const due: PendingSpawn[] = [];
    while (this.pending.length > 0 && this.pending[0].at <= this.clock) {
      due.push(this.pending.shift()!);
    }
    if (this.state === 'spawning' && this.pending.length === 0) this.state = 'active';
    return due;
  }

  /** Wave ends when it was fully spawned and nothing is alive. */
  isWaveComplete(aliveEnemies: number): boolean {
    return this.state === 'active' && this.pending.length === 0 && aliveEnemies === 0;
  }

  startIntermission(seconds: number): void {
    this.state = 'intermission';
    this.intermissionTimer = seconds;
  }

  /** Tick intermission; true when the countdown finished. */
  updateIntermission(dt: number): boolean {
    if (this.state !== 'intermission') return false;
    this.intermissionTimer -= dt;
    if (this.intermissionTimer <= 0) {
      this.intermissionTimer = 0;
      return true;
    }
    return false;
  }

  get intermissionLeft(): number {
    return this.intermissionTimer;
  }
}
