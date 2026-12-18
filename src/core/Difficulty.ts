/**
 * Difficulty presets. All content is authored for "engineer" (normal);
 * other modes scale from there.
 */
export type DifficultyId = 'artificer' | 'engineer' | 'master' | 'ironman';

export interface DifficultyMods {
  id: DifficultyId;
  label: string;
  description: string;
  /** enemy HP multiplier */
  hp: number;
  /** enemy speed multiplier */
  speed: number;
  /** gold income multiplier (kills + waves) */
  gold: number;
  /** starting city integrity */
  integrity: number;
  /** a leak that would end the run instead: restart map on defeat */
  ironman: boolean;
}

export const DIFFICULTIES: Record<DifficultyId, DifficultyMods> = {
  artificer: {
    id: 'artificer',
    label: 'Artificer',
    description: 'Relaxed. Weaker foes, deeper pockets.',
    hp: 0.8,
    speed: 1,
    gold: 1.3,
    integrity: 25,
    ironman: false,
  },
  engineer: {
    id: 'engineer',
    label: 'Engineer',
    description: 'The intended experience.',
    hp: 1,
    speed: 1,
    gold: 1,
    integrity: 20,
    ironman: false,
  },
  master: {
    id: 'master',
    label: 'Master',
    description: 'Tougher foes, tighter budgets.',
    hp: 1.15,
    speed: 1.03,
    gold: 0.95,
    integrity: 16,
    ironman: false,
  },
  ironman: {
    id: 'ironman',
    label: 'Ironman',
    description: 'Master rules. One point of integrity. No retries.',
    hp: 1.15,
    speed: 1.03,
    gold: 0.95,
    integrity: 1,
    ironman: true,
  },
};

export const DIFFICULTY_ORDER: DifficultyId[] = ['artificer', 'engineer', 'master', 'ironman'];

/** Modes selectable at campaign start (ironman is unlock-gated). */
export const SELECTABLE_DIFFICULTIES: DifficultyId[] = ['artificer', 'engineer', 'master'];

export function isIronmanUnlocked(saveIronman: boolean): boolean {
  return saveIronman;
}
