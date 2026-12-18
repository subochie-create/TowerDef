/**
 * Runtime feel/accessibility flags (Stage C).
 *
 * Persisted in the save (settings block, schema v5) and copied into this
 * module at battle start so systems outside scenes (Enemy) can read them
 * without threading parameters through constructors. Settings writes take
 * effect immediately (settings is unreachable mid-battle); BattleScene also
 * re-copies the saved values at create() for robustness.
 */
export const feelFlags = {
  /** camera shake on explosions */
  shake: true,
  /** lightning screen-flash + explosion ground-flash */
  flash: true,
  /** floating combat text (+gold / -integrity) */
  floaters: true,
  /** shape markers for status effects (not colour-only) */
  colorblind: false,
};

export type FeelFlagName = keyof typeof feelFlags;