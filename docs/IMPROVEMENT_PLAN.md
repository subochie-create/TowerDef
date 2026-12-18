# Improvement Plan — post-v0.10.1 roadmap

User directive (2026-12-18): build **all** suggested improvement packages,
staged, independently. Each stage ends with gates green (typecheck, vitest,
build, balance) and its own commit; releases tag on completion.

## Stage A — Headless balance simulator

Goal: evidence-based tuning instead of "awaits playtests".

- `src/sim/mockScene.ts` — stub Phaser scene (add.image/graphics/textures,
  tweens, time) satisfying the real `Enemy`/`Tower`/`Projectile` classes.
- `src/sim/BattleSim.ts` — pure headless battle loop reusing the real combat
  classes: WaveDirector spawns, distance-along-track movement, tower targeting,
  projectile travel, simplified hit resolution (single/splash/status), economy
  (kill gold + wave rewards), between-wave spend phase (place + upgrade policy).
  Auto-anchor placement: fixed maps = perpendicular offsets along the path;
  open maps = empty cells nearest the entry→goal route (towers cover, don't
  maze — documented simplification). Perks ignored (conservative).
- Named compositions: `basic`, `balanced` (air-aware), `elite`.
- `tests/sim.test.ts` — runs the matrix (6 maps × 3 difficulties ×
  compositions), prints a report table, asserts soft bounds:
  Engineer+balanced wins every map; Master+balanced wins every map after
  Stage B tuning.

Acceptance: report table in CI output; Engineer/Master winnable assertions.

## Stage B — Difficulty curve pass

Use Stage A numbers to tune: enemy HP/speed per difficulty (DifficultyMods),
wave rewards, tower costs, integrity. No map trivial or unwinnable; gold
economy neither starving nor flooding (sim reports surplus).

## Stage C — Feel options + colorblind (save schema v5)

Settings: screen-shake toggle, lightning/flash intensity, floating combat
text toggle, colorblind status markers (shape glyphs beside HP bars:
snowflake/poison-drop/star — not color-only). Save v4→v5 migration + test.

## Stage D — Audio identity (procedural)

- `scripts/gen-audio.mjs`: 8 distinct tower-fire voices + boss sting.
- `scripts/gen-music.mjs`: per-act loops (4) selected by map act; intensity
  handled by per-act arrangement, not runtime layering (simpler, still distinct).
- BattleScene/AudioManager wiring with fallback to existing keys.

## Stage E — Onboarding & meta UX

- First-run coach marks on the first battle (build → wave → upgrade → sell),
  persisted (save v5 `tutorials` list).
- Results breakdown: per-tower damage contribution (projectile owner tracking),
  gold earned, leaks.
- Pause menu: live run stats + abandon-run confirm.
- Codex: behavior tips on enemy entries, portraits on character entries.

## Stage F — Content expansion

- **Endless/survival mode**: infinite scaling waves on completed maps,
  personal best persisted (save v5), wave scaling curve from Stage A data.
- **Act V**: two new maps (fixed-path "Riverside Docks", open-field
  "Clockwork Spire") reusing the existing art pool (tiles/units), new story
  beats, one reskin-boss each. Data-driven; no new assets required.

## Stage G — Polish leftovers (asset-dependent items queued)

- Colorblind palette ships in Stage C.
- UI-kit 9-slice panels + menu key art: prompts exist in `docs/ART_PROMPTS.md`
  §9/§11 — **blocked on user generation** (ChatGPT); integration ready.
- Grading/darkness/sizing tuning: knobs documented; revisit with playtest data.

## Execution order

A → B → C → D → E → F → G(queued) → release tag + deploy verify.