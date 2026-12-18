import { bus } from './bus';
import { saveManager } from './SaveManager';
import { ACHIEVEMENTS, CODEX, MAPS, enemyById } from '../data';
import type { AchievementDef } from './types';

/**
 * Achievement tracking. A few are event-driven (battle outcomes, boss kills,
 * hoarding gold); the rest are derived from persisted save state and checked
 * via refresh() after progress is written. Unlocks persist to the save
 * (schema v7 `achievements`) and emit `achievement:unlocked` for toasts.
 *
 * Init once at boot (BootScene); singleton like audio/save.
 */
class Achievements {
  private readonly defs: AchievementDef[] = ACHIEVEMENTS;
  private unlocked = new Set<string>();
  private inited = false;

  init(): void {
    if (this.inited) return;
    this.inited = true;
    this.unlocked = new Set(saveManager.load().achievements ?? []);

    bus.on('game:over', (e) => this.onGameOver(e));
    bus.on('enemy:killed', (e) => {
      if (enemyById.get(e.enemyId)?.boss) this.unlock('boss-slayer', true);
    });
    bus.on('gold:changed', (e) => {
      if (e.gold >= 500) this.unlock('fortune', true);
    });

    // retroactively credit anything already earned (silently — no toast spam on load)
    this.refresh(false);
  }

  private onGameOver(e: { won: boolean; leaks: number; difficulty: string }): void {
    if (!e.won) return;
    this.unlock('first-win', true);
    if (e.leaks === 0) this.unlock('flawless', true);
    if (e.difficulty === 'master') this.unlock('master-win', true);
    if (e.difficulty === 'ironman') this.unlock('ironman-win', true);
  }

  /** Evaluate save-derived achievements. Call after progress persists. */
  refresh(toast: boolean): void {
    const save = saveManager.load();
    const codex = save.codex?.length ?? 0;
    if (codex >= 15) this.unlock('codex-scholar', toast);
    if (codex >= CODEX.length) this.unlock('codex-master', toast);
    if ((save.completedMaps?.length ?? 0) >= MAPS.length) this.unlock('campaign', toast);
    if (Object.values(save.stars ?? {}).some((s) => s >= 3)) this.unlock('three-star', toast);
    const bests = Object.values(save.endlessBest ?? {});
    if (bests.some((b) => b >= 20)) this.unlock('endless-20', toast);
    if (bests.some((b) => b >= 40)) this.unlock('endless-40', toast);
    if ((save.tree?.length ?? 0) >= 1) this.unlock('tree-first', toast);
  }

  unlock(id: string, toast: boolean): void {
    if (this.unlocked.has(id)) return;
    if (!this.defs.some((d) => d.id === id)) return; // unknown-id guard
    this.unlocked.add(id);
    saveManager.update((save) => {
      if (!save.achievements.includes(id)) save.achievements.push(id);
    });
    if (toast) bus.emit('achievement:unlocked', { id });
  }

  isUnlocked(id: string): boolean {
    return this.unlocked.has(id);
  }
  count(): number {
    return this.unlocked.size;
  }
  all(): readonly AchievementDef[] {
    return this.defs;
  }
  titleOf(id: string): string {
    return this.defs.find((d) => d.id === id)?.title ?? id;
  }
}

export const achievements = new Achievements();