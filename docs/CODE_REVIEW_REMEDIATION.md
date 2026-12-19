# Brasshold Siege — CODE_REVIEW.md Remediation Log

Source: independent senior code review, 2026-12-19 (`docs/CODE_REVIEW.md` — 20 findings R1–R20, no P0; the review doc itself is intentionally left untracked per project decision).

Execution: 8 sequenced packages (correctness → persistence → perf/HUD → audio/progression → dead code → PWA/hardening → docs/constants → UX). After every package: `npx tsc --noEmit`, `npx vitest run`, `npm run balance`; after the hardening package also `npm run build` (stamps `dist/sw.js`). Baseline at review time: 172 tests passing; final: **199 passing / 2 skipped** (+27 new tests, −1 removed dead-code test, including the post-implementation review pass below).

Status legend: `[x]` addressed · `[w]` deferred/wontfix (reason given).

Pre-implementation decisions (recorded before coding):
- **R8** — doc-fix only; the per-difficulty completion schema (v9) was rejected for this pass.
- **R10** — `SaveManager.reset()` removed (not kept-and-fixed); reintroduce with a proper "reset progress" flow if ever needed.
- **R17 CSP** — deferred with documented rationale (see `docs/HARDENING.md`); the challenge pass corrected the rationale: the dev obstacle is `connect-src 'self'` vs Vite's HMR **WebSocket**, not inline scripts, and Phaser needs no `unsafe-eval` (audited).
- `docs/CODE_REVIEW.md` stays untracked; this log references findings by ID.

## Findings status

| ID | Sev | Status | Commit |
|----|-----|--------|--------|
| R1 | P1 | [x] | `5ddb8b2` |
| R2 | P2 | [x] | `5ddb8b2` |
| R3 | P2 | [x] | `0633185` |
| R4 | P3 | [x] | `f7f3c84` |
| R5 | P3 | [x] | `5ddb8b2` |
| R6 | P3 | [x] | `5ddb8b2` |
| R7 | P3 | [x] | `050149a` |
| R8 | P3 | [x] (doc-fix per decision) | `050149a` |
| R9 | P3 | [x] | `050149a` |
| R10 | P3 | [x] (reset() removed per decision) | `bf88e73` |
| R11 | P3 | [x] | `5ddb8b2` |
| R12 | P3 | [x] | `f7f3c84` |
| R13 | P3 | [x] | `a48c26a` |
| R14 | P3 | [x] | `0633185` |
| R15 | P3 | [x] | `22d5cb0` |
| R16 | P3 | [x] | `22d5cb0` |
| R17 | P3 | [x] (CSP item [w] — deferred, documented) | `a48c26a` |
| R18 | P3 | [x] | `6e45c6f` |
| R19 | P3 | [x] | `f7f3c84` |
| R20 | P3 | [x] | `22d5cb0` |

## Resolution log

### R1 — Towers buildable on enemy spawn cells (P1) `5ddb8b2`
Fix at the pathing layer so every caller inherits it: `findPath` rejects a blocked **start** symmetrically with the goal check, placed before the `start === goal` shortcut (`src/pathing/GridPath.ts:75`); `isPlacementValid` additionally rejects entry/goal candidate cells explicitly (`GridPath.ts:163`); header comment states the full rule. `BattleScene.canPlaceAt` needed no change (it delegates). All `routeFor` call sites audited safe: reroute starts from `nearestOpenCell` (never blocked), spawn/preview/sim start from entry cells (never in `blocked`, and post-fix never tower-occupied; BattleSim never calls `isPlacementValid`).
Tests: `tests/gridpath.test.ts` (blocked start → null incl. the `start===goal` ordering pin; entry/goal cells invalid on a bare grid), `tests/maps.test.ts` (no entry/goal cell buildable on any open map — reproduces the review's empirical table).

### R2 — Save sanitize lacked range validation; `stars > 3` hard-crashed Map Select `5ddb8b2`
Range clamps in the single sanitize gate (`src/core/SaveManager.ts`): `stars` → [0,3] (both ends — negative stars also threw via `'☆'.repeat(3 - stars)`; `SaveManager.ts:226`), `endlessBest`/`bp` → ≥0, volumes → [0,1] in `normalizeSettings`, `sanitizeDailyBest` fields clamped (nonNeg/stars03 helpers). No duplicate clamp at the MapSelectScene crash site — every consumer reads through `load()`.
Tests: `tests/save.test.ts` "clamps out-of-range numbers" (tampered current-version save).

### R3 — `codex:unlock` fan-out did a full save rewrite per spawn/dialogue line `0633185`
`installCodexPersistence(bus, manager)` (`src/core/CodexPersistence.ts:30`) keeps a session-level seen-set seeded from the save and persists only genuinely new entry ids — repeat unlocks cost **zero** I/O. BootScene rewired (`src/scenes/BootScene.ts:24`); the handler still outlives the scene (no shutdown unsubscribe). DI signature chosen because the `saveManager` singleton isn't swappable. Documented trade: loses the accidental self-heal if storage is cleared externally mid-session (tamper-only territory).
Tests: `tests/codex-persistence.test.ts` — counting `StorageLike`: duplicate unlock → exactly one write; 40-spawn wave of one type → 1 write (was 40); boot-seeded save never rewrites known entries.

### R4 — Unconditional per-frame bus emits rebuilt the HUD every frame `f7f3c84`
The review's "drop the tail emits" option was **rejected after verification**: the tail emits were the only HUD sync for kill rewards, leaks, and passive gold (`enemy:leaked` has no listeners; wave reward already refreshed directly). Implemented instead: trackers (`hudGold`/`hudIntegrity`) update inside `refreshHud` (`BattleScene.ts:1590`); mutation-site emits added for kill rewards, leaks, wave-reward gold **and** per-wave repairs (the challenge pass found the wave-reward block would otherwise starve the Achievements `fortune` check — the old unconditional tail accidentally covered it); the tail emits are now conditional on tracker drift and fire only for unannounced changes (passive gold). Idle frames no longer touch the HUD.

### R5 — Same-frame wave-button double press could drop a wave's spawn queue `5ddb8b2`
State guard in `onWaveButton` (`BattleScene.ts:1997`): only `'pre'`/`'intermission'` may start a wave. Covers both UI entry points (HUD button, debug key N); the `update()` auto-start runs while `'intermission'` and is unaffected.
Tests: `tests/scene-flow.test.ts` reproduces the race through the real input pipeline (two mousedowns on the button in one flush → without the guard `waveIndex` jumps to 1 and wave 1's pending spawns are dropped; with it, `waveIndex` stays 0 and enemies spawn). Harness notes: the opening camera reveal is wall-clock driven (Phaser's TweenManager reads `Date.now`), so the test skips it via `endReveal()` and commits pointer position in its own flush.

### R6 — `EventBus.emit` had no per-handler isolation `5ddb8b2`
`emit` iterates a snapshot copy and wraps each handler in try/catch (log-and-continue, logged at most once per event type to avoid per-frame spam — `src/core/EventBus.ts:8`). All five current `bus.on` sites verified: none subscribes during dispatch, so snapshot semantics change no current behavior.
Tests: new `tests/eventbus.test.ts` (throwing handler doesn't block others or propagate; mid-emit subscribers miss the in-flight event; self-unsubscribe safe; log-once).

### R7 — Music track didn't switch while muted; stale act resumed after unmute `050149a`
Redesigned per the challenge pass (the naive "record key before the guard" design would have double-played every act switch — `stopByKey(this.musicKey)` would stop the *new* key): `musicKey` = last **requested** track (intent, recorded even while muted/blocked), `playingKey` = track actually sounding (`src/core/AudioManager.ts:61`). Track switches stop the previous playing key; `setMusicVolume` replays the **requested** act on unmute and resets `playingKey` after `stopAll`; `startMusic(key = this.musicKey)` — the new default also fixes a **pre-existing** double-play the review missed (MainMenuScene/Settings "Test music" called bare `startMusic()` over a still-playing act track).
Tests: new `tests/audio.test.ts` (stub sound manager, fresh instance per test): act switch stops the previous act; muted request survives to unmute; bare gesture resumes the requested act; blocked audio never crashes and retries; re-request is a no-op.

### R8 — Ironman unlock logic vs documented semantics `050149a`
Doc-fix per decision: `SaveManager.ironmanUnlocked` field comment and both ResultScene comments (`applyProgress` doc + inline) now describe the actual rule — *any single map won on Master once the campaign is complete* (`completedMaps` is not difficulty-tagged). No schema change, no user-facing text existed to correct.

### R9 — Daily challenge stale across UTC midnight `050149a`
`DailyScene` gained a ~1 Hz rollover check (`dayCheckTimer`, `src/scenes/DailyScene.ts:24`): when `todayKey()` drifts from the rendered `displayedKey`, the scene restarts (re-renders with the new day). `start()` re-derives `getDaily(todayKey())` at click time, so a midnight crossing mid-browse launches/records **today's** challenge even inside the sub-second display window.
Tests: `tests/daily-scene.test.ts` (added in the review pass) — jsdom harness boots DailyScene, freezes the clock 26h ahead with `vi.setSystemTime`, and pins the restart-on-drift + no-restart-on-stable-day behavior.

### R10 — Dead code surface `bf88e73`
Removed after independent zero-consumer greps over `src/`, `tests/`, `scripts/`, `public/` (tsc enforces the remainder): `tower:placed`/`tower:sold`/`spell:cast` emits + `GameEventMap` entries; `perk:offered` entry (never emitted — `offerPerks` builds its UI directly); `TowerPanel.refreshCosts()` (cost text is set at construction from `costOf`, which closes over the per-run tree mods — cannot go stale; `refreshStyles` still uses `costOf` live for affordability); `UiButton.onClick` rebind API (unused; dropped click SFX/pressed paint and gated on `bg.alpha > 0.4` float equality); `DialogueSceneData.markSeen` (never passed); `SaveManager.reset()` + its test (removed per decision — the promoted-memory inconsistency is moot without a caller).

### R11 — Boss nameplate could attach to the wrong enemy `5ddb8b2`
`spawnEnemy` returns `Enemy | null` (`BattleScene.ts:2022`); the spawn loop plates the **returned** enemy instead of `enemies[length - 1]`, which belonged to a previous spawn when a spawn was skipped (unknown id / route failure — both data-guarded).

### R12 — Hot-path waste bundle `f7f3c84`
(1) `isPlacementValid` memoized per cell during placement (`BattleScene.ts:1796`) — **whole-map** invalidation on place/sell (placing a tower changes *other* cells' validity), reset in `create()` (scene instances are reused), and explicitly **never** caches the whole `canPlaceAt` result (the enemy-on-cell scan must stay live — stale-green-ghost hazard); valid only for the no-`extraBlocked` call shape (documented at the field, `BattleScene.ts:220`). (2) `checkWaveEnd` counts alive enemies in place (no per-frame array allocation). (3) `create()` loads the save once for quality + feel flags.

### R13 — Service-worker install was all-or-nothing `a48c26a`
Install now adds precache URLs individually with per-URL catch + `Promise.all` (`public/sw.js:31`) — one 404 no longer fails the whole install and strands clients on the old SW; `skipWaiting()` always runs. Failures are logged; the runtime cache-fill path repopulates gaps (different failure shape than today's silent stale-SW retention — not strictly worse). The `PRECACHE` stamp is untouched, so `tests/sw-precache.test.ts` still matches.

### R14 — Corrupt save silently discarded, no recovery copy `0633185`
`load()`'s catch copies the raw payload to `SAVE_KEY + '-corrupt-backup'` (`CORRUPT_BACKUP_KEY`, `src/core/SaveManager.ts:9`) before returning defaults — best-effort (the backup `setItem` is exactly what throws in quota/private-mode, so it has its own try/catch) and write-once per instance (`load()` is called frequently). Landed **before/together with** R3, whose boot seeding calls `load()` on a possibly-corrupt save.
Tests: recovery copy survives a later `save()`; hostile-storage variant must not throw.

### R15 — Documentation drift `22d5cb0`
README: 8 maps, 197 tests (written after the packages added tests), `public/assets/art/` path (`images/` was an empty legacy dir), Phase 6b checked, structure tree += Daily/Settings/Achievements scenes, `entities/Auras`, `sim/`, endless generator. `scripts/gen-music.mjs` header: act1–**act5** (`ACTS` has five; `tests/gen-music.test.ts` iterates ACTS dynamically — unaffected). `src/sim/BattleSim.ts` header: perks **approximated** (not ignored) + goals[0] note (see R20).

### R16 — `PREP_GOLD`/`START_GOLD` duplicated with no drift test `22d5cb0`
`PREP_GOLD = 220` now lives once in `src/core/Balance.ts:46`; imported by BattleScene, BattleSim, **and `tests/economy.test.ts`** — the fourth copy the challenge pass found (without it the drift test would pass while the economy floor computed against stale gold). `scripts/balance-constants.mjs` exports `START_GOLD` (consumed by `balance-model.mjs`); `tests/balance-sync.test.ts:53` pins CLI ↔ live and forbids a private literal in the model — same pattern as the existing difficulty pins.

### R17 — Security/accessibility hardening bundle `a48c26a`
- CSP: **[w] deferred** — recorded in `docs/HARDENING.md` with the corrected rationale (HMR WebSocket vs `connect-src 'self'`, not inline scripts; Phaser audited: no `unsafe-eval` needed) and a ready-to-adopt policy for when it matters.
- Pinch-zoom: kept disabled + WCAG 1.4.4 trade-off comment in `index.html` and `docs/HARDENING.md`.
- `ci.yml`: `permissions: contents: read` added (least privilege; `pages.yml` already scoped).
- LAN binding / save trust: documented as intentional / out of scope in `docs/HARDENING.md`.
- Logged observation (not fixed): `sw-precache.test.ts` never runs in CI because tests precede the build (`skipIf(!dist/sw.js)`).

### R18 — No asset-loading progress indicator `6e45c6f`
`PreloadScene` shows a themed "Loading… n%" text driven by `Phaser.Loader.Events.PROGRESS` over ~170 files (`src/scenes/PreloadScene.ts:134`), destroyed on COMPLETE. No test harness boots PreloadScene (scene-flow starts at MapSelect; visual-harness at Battle) — verified via build + gates + manual reasoning.

### R19 — `isOverUi` hardcoded SelectionPanel geometry `f7f3c84`
`SelectionPanel` now exports `selectionPanelRect()` / `isOverSelectionPanel(x, y)` built from the real constants (`src/ui/SelectionPanel.ts:43`); `isOverUi` uses them (`BattleScene.ts:1691`). The magic numbers had **already drifted**: the old gate over-blocked y∈[348,352) (panel bottom is 348) and leaked the x=1018 edge (strict `>`). The exported rect is edge-inclusive — a small, arguably-more-correct behavior delta noted in the test.
Tests: new `tests/selection-panel.test.ts` pins the rect against the constants and flips at each edge.

### R20 — `BattleSim` fidelity notes `22d5cb0`
Header corrected (perks approximated via the shared multiplier object — with the by-reference fragility noted inline at the application site; goals[0] assumption documented). The single-goal assumption is now **pinned by data** (`tests/data.test.ts:55` — every open map has exactly one goal) and commented at all five `goals[0]` sites (BattleScene reroute/spawn/preview, BattleSim openAnchors/spawn). `runSim`'s non-null map/tower lookups replaced with guarded `requireMap`/`requireTower` errors (clear message if the sim is ever fed user input).

## Corrections to the review recorded during implementation

The pre-implementation challenge pass (independent subagent verification) corrected four review/plan items; all corrections are reflected above:
1. **R4**: the tail emits were load-bearing (only HUD sync for kills/leaks/passive gold) — "drop them" was unsafe; implemented as conditional emits + mutation-site emits instead.
2. **R7**: the literal "record key before the guard" design would double-play on every act switch — implemented as requested-vs-playing key tracking instead.
3. **R16**: the constant was duplicated in **four** places (the review counted three) — `tests/economy.test.ts:38` included.
4. **R19**: the hardcoded geometry had already drifted 4px (not merely "would desync").

## Post-implementation review pass

An independent reviewer subagent audited the full batch (`ca180d7..326f8af`): diff-level regression hunt, caller traces for every changed function, mutation-testing of all new tests (every one fails without its fix), gate re-runs (4× suite, zero flakiness, shuffled audio seeds), and log-accuracy verification (all file:line citations check out). Verdict: **SHIP** (P1–P8; two packages SHIP-WITH-NITS). Its seven points and dispositions:

1. **SIM-1 (new finding, logged — NOT fixed in this batch):** `npm run sim` fails — spire is unwinnable on master (balanced comp loses at wave 6; basic at 12; elite at 3). **Verified pre-existing**: the baseline `ca180d7` was extracted and run separately — byte-identical failure and identical sim rows — so the batch's BattleSim changes (R16 import, R20 guards) are behavior-neutral. Not fixed here: balance changes are gameplay-design decisions outside a review-remediation scope, and the review's own gate table never included the sim matrix. **Recommendation (separate work):** investigate spire/master balance (the analytical `npm run balance` model reports no critical flags, so either the `balanced` comp is under-built for spire/master or the map is genuinely hard on Master) and consider wiring the `SIM_FULL` matrix into a scheduled CI job — same class of gap as the sw-precache CI-order observation in `docs/HARDENING.md`. (`gh` is unavailable in this environment, so no GitHub issue was filed; this log entry is the ticket.)
2. **R9 had no test** → fixed: `tests/daily-scene.test.ts` added (rollover restart + no-restart pins, fake-clock driven).
3. **`tests/audio.test.ts` coupled to the saveManager singleton's localStorage** (order-safe today, latently fragile) → fixed: `beforeEach` now clears localStorage so every test starts from default settings.
4. **R11 (boss plate) untested** → left as-is by decision: the fix is traced correct, the skip paths are data-guarded ("shouldn't happen"), and pinning would require synthetic wave-data injection; the plan recorded "no test" and the reviewer concurred.
5. **README test count drift** ("197" understated the 199-test suite) → fixed drift-resistant: the hardcoded number is removed from README entirely (the review's original complaint was a stale count; a number here will always go stale).
6. **Missing trailing newlines** in `tests/balance-sync.test.ts` / `tests/scene-flow.test.ts` → fixed (pre-existing, confirmed against baseline).
7. **`corruptBackupDone` consumed even when the backup write fails** → no code change (reviewer agreed it's the right trade-off: retrying a throwing `setItem` on every `load()` puts failing I/O on the hot path); documented as a known choice in the `SaveManager.load()` comment.

## Completion audit

- All 20 findings have status `[x]` or an explicit `[w]` with reason (R17 CSP item); one new pre-existing finding (SIM-1) logged with disposition.
- Gates green at every package and after the final commits: `tsc --noEmit` clean; `vitest run` **199 passed / 2 skipped**; `npm run balance` clean; `npm run build` OK (sw.js stamped, 177 precache entries); `tests/sw-precache.test.ts` passes against the stamped `dist/sw.js`.
- No finding was closed by an unrelated change; each commit cites its finding IDs.
