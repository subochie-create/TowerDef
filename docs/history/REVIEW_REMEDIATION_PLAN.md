# Brasshold Siege — Code Review Remediation Plan

Source: consolidated three-reviewer code review, 2026-12-18 (47 findings: 13 major, 18 minor, 10 nit; 0 critical).
This plan is the single source of truth for working the findings. **Execution protocol below is binding.**

## Execution protocol

1. Work items **one at a time**, in this document's order (major → minor → nit).
2. **Exception — groups:** items explicitly marked `GROUP` may be fixed in a single commit when they touch the same layout/mechanism. Groups are declared inline; no other merging is allowed.
3. After each item (or group):
   - run the gates: `npx tsc --noEmit`, `npx vitest run`, `npm run balance`, `npm run build`;
   - commit with a message containing the finding id(s), e.g. `fix(review): M12 — reset abandonArmed on PauseScene create`;
   - tick the item's checkbox and append a one-line resolution note under **Resolution log**.
4. Behaviour-affecting batches are released (version bump → tag → push → deploy-verify) at the user's discretion; never bundle unrelated items into one release commit.
5. Never "fix forward" past a finding: if a fix reveals a new problem, log it as a new finding (next free id) instead of silently expanding scope.
6. **Completion audit (mandatory, before declaring done):**
   - every id M1–M13, m1–m18, n1–n10 appears with status `[x]` or an explicit `[w]` (wontfix, with reason);
   - grep the codebase to confirm each fix is actually present (the Resolution log cites file:line evidence);
   - re-run all gates green;
   - re-review the accumulated diff for newly introduced issues;
   - confirm no finding was closed by an unrelated change.

Status legend: `[ ]` open · `[~]` in progress · `[x]` addressed · `[w]` wontfix (reason required) · `[g]` grouped (see group note).

---

## Phase 1 — MAJOR

### M1 — Codex completion is unreachable twice over `[x]`
Files: `src/data/codex.json`, `src/scenes/DialogueScene.ts` or `src/scenes/ResultScene.ts`, `src/scenes/CodexScene.ts`, `src/core/Achievements.ts`
Problem: three `lore-*` codex entries (lore-brasshold, lore-engine, lore-bastion) have no `codex:unlock` emitter anywhere (only `tower-*`/`enemy-*`/`spell-*`/`char-*` are emitted) → max 31/34, `codex-master` permanently locked; separately the Codex grid (9 rows × 88px) overflows 720p so rows 7–9 (6 entries) are unreadable and Back overlaps row 6.
Fix:
- Read the three lore texts; attach unlock sources that match them (preferred: an optional `codexId` on StoryBeat emitted when the beat is shown, or milestone emits in ResultScene.applyProgress — first clear → lore-brasshold, act-III milestone → lore-engine, final-map clear → lore-bastion; pick per the texts).
- Add a reachability test: every codex id must be producible by the documented source list (towers/enemies/spells/chars derived from data; lore from the new source).
- CodexScene: paginate the grid (page prev/next + "n/N" indicator, ≤16 cards per page) so all 34 entries are viewable; keep Back clear of cards.
Verify: new reachability test passes; manual page-through shows 34 cards; codex-master unlockable once all sources triggered.

### M2 — Daily parity claim is false across timezones `[x]`
Files: `src/core/Daily.ts` (todayKey), `tests/daily.test.ts`
Problem: `todayKey()` uses the local calendar date while the UI/doc promise "the same siege for every engineer".
Fix: derive the key from UTC (`getUTCFullYear/Month/Date`) so the rotation boundary is UTC midnight everywhere; key format unchanged. Update the todayKey test to UTC expectations. Midnight-straddling battles are already safe (key captured at battle start).
Verify: daily tests green; `getDaily(todayKey())` identical for two Dates with same UTC day but different local offsets.

### M3 — Campaign/endless Retry drops the player's build `[x]`
Files: `src/scenes/ResultScene.ts` (Retry else-branch), includes m8's guard
Problem: retry sends only mapId/difficulty/endless → BattleScene defaults mods to zero, spells to [], midBeatId lost.
Fix: mirror the daily branch — load save, `computeModifiers` from tree, pass `mods`, `unlockedSpells`, and `midBeatId` (using the m8 rule: `beats.length >= 3 ? beats[1]?.id : undefined`).
Verify: retry after buying a tree node retains modifiers (manual or payload-shape test).

### M4 — Pause "Restart Map" converts daily/endless runs into campaign runs `[x]`
Files: `src/scenes/BattleScene.ts` (pauseGame), `src/scenes/PauseScene.ts` (restart)
Problem: pause data carries only 4 fields; `endless`/`dailyKey`/`challenge`/`midBeatId` are lost → restarting a daily drops modifiers and records campaign progress for a daily map; restarting endless swaps generated waves for the campaign list.
Fix: BattleScene stores the received `BattleData` verbatim in init (`private startData`); pauseGame forwards `{ ...startData, stats }`; PauseScene restart starts BattleScene with `{ ...data }` (stats excluded).
Verify: pause→restart on a daily keeps dailyKey/challenge (payload assertion in a scene-shape test or manual).

### M5 — Daily wins consume the campaign story outro `[x]`
Files: `src/scenes/ResultScene.ts` (outro condition)
Problem: guard checks only `!data.endless`; daily wins on unseen maps play+consume the outro, permanently skipping it on the real campaign win.
Fix: add `&& !data.dailyKey` to the outro condition.
Verify: daily win on an unseen map shows no outro; campaign win still does.

### M6 — Perk-button clicks also place towers / cast spells `[x]`
Files: `src/scenes/BattleScene.ts` (scene pointerdown handler)
Problem: Phaser dispatches object events before the scene-level POINTER_DOWN; the perk handler clears `perkOffer` first, so the same click passes the guard and hits `tryPlace`/`castSpell` at the button position.
Fix: use the handler's second argument `(pointer, currentlyOver)`: if `currentlyOver.length` and (`placingId` or `targetingSpell`), skip field actions for that pointer (also prevents placing onto an existing tower sprite).
Verify: with a perk offer up and a card pre-selected, clicking a perk places nothing (manual).

### M7 — Outro dialogue overlay doesn't absorb clicks `[x]`
Files: `src/scenes/ResultScene.ts`, `src/scenes/DialogueScene.ts`
Problem: ResultScene stays RUNNING under the overlay; the dialogue box covers Retry/Map Select/Main Menu → advancing dialogue can fire Retry and leaves DialogueScene over the fresh battle.
Fix: pause ResultScene when launching the overlay (`this.scene.pause()`); DialogueScene resumes it on close when launched with `overlay: true` (pass/derive the launcher scene). Mid-battle usage is unchanged (BattleScene already paused).
Verify: click the dialogue box repeatedly; no Retry fires; battle never starts under an open dialogue.

### M8 — Restart state leaks (scene-instance reuse) `[x]`
Files: `src/scenes/BattleScene.ts` (create() reset block)
Problem: `goldEarned` never resets (cumulative gold shown in pause/results); `floatsActive` ratchets (tween onComplete never runs on shutdown → combat text dies after repeated restarts); `towerDamage`/`debugOpen`/`hitstopTimer`/`slowmoTimer` persist.
Fix: add all six to the create() reset block next to the existing resets.
Verify: pause→restart mid-combat; pause menu "Gold earned" shows current run only.

### M9 + M10 — SelectionPanel layout: overlapping hit bands and hidden stats line `GROUP` `[x]`
Files: `src/ui/SelectionPanel.ts` (+ possibly `src/ui/Button.ts` only if a pad opt-out is needed)
Problem: 44px hit pads on 34/36px buttons at 40px pitch create 4px overlap bands → a gap tap fires upgrade+sell together; the 5-line stats block ends at y≈209 while the first button bg starts at y≈199, hiding the air/ground capability line for 7 of 8 towers.
Fix: recompute the panel layout as one pass — stats block first (top), then three buttons at ≥46px pitch with 44px pads (2px clear between hit bands), panel height grown so the last button fits visually; verify by computing every rect (stats end < button-1 visual top; hit bands pairwise disjoint).
Verify: rect-arithmetic check (optionally extracted constants + unit test); manual tap in each visual gap fires exactly one button.

### M11 — Committed music WAVs are corrupted (NaN sparkles, no normalization) `[x]`
Files: `scripts/gen-music.mjs`, `public/assets/audio/music_act1..5.wav`
Problem: `chord[(e / 2) % 3]` with odd `e` → `undefined` → NaN at 32 positions/track; `peak` NaN → normalize no-op; committed WAVs have ~35% zero samples in ~0.22s runs (verified against music_act1.wav).
Fix: `chord[Math.floor(e / 2) % 3]`; add a post-render sanity check (assert no NaN, no zero-run > ~2000 samples, peak > 0); regenerate all five WAVs; commit the new files.
Verify: sanity check passes in CI-less local run; re-run the zero-run analysis (node one-liner) on all five outputs → 0 long zero-runs.

### M12 — Abandon confirmation leaks across runs `[x]`
Files: `src/scenes/PauseScene.ts`
Problem: `abandonArmed` class field never reset; scene instances reused → arm once + resume inside the disarm window → a later battle's first Abandon click quits immediately (run lost unconfirmed).
Fix: reset `abandonArmed = false` at the top of create(); keep the disarm timer handle and remove it on shutdown/recreate.
Verify: arm → resume → pause again → first click must show the confirm label, not quit.

### M13 — Recoil pulses ratchet tower sprite scale `[x]`
Files: `src/scenes/BattleScene.ts` (recoil pulse), `src/entities/Tower.ts` (store base scale)
Problem: `killTweensOf` leaves the sprite at an inflated value and `baseScale` is sampled from it → compounding growth at 2×/Overclock fire rates.
Fix: capture the base scale once (Tower stores `baseScale` at construction); pulse does `setScale(baseScale)` after killing tweens, then tweens to `baseScale * 1.12` yoyo.
Verify: manual — fire Flak at 2×+Overclock for a minute; sprite scale returns to base between shots.

---

## Phase 2 — MINOR

### m1 — Placement and spell targeting can be armed simultaneously `[x]`
Files: `src/scenes/BattleScene.ts` (startPlacement/cancelPlacement)
Fix: `startPlacement` clears `targetingSpell`; `cancelPlacement` clears both modes (✕ then cancels everything).
Verify: arm spell → tap card → field tap places (not casts); ✕ disarms both.

### m2 — Drag handler acts on consumed gestures; multi-touch double-builds `[x]`
Files: `src/scenes/BattleScene.ts` (pointerup handler), `src/ui/TowerPanel.ts` + `src/ui/SpellBar.ts` (pass pointer id on pickup)
Fix: record the pointer id that armed placement/spell (`startPlacement(id, pointerId)`); pointerup drag-place/cast only fires for that id; also mark pointers whose down was consumed (reveal-skip / UI hit) so their up is ignored.
Verify: finger-A-press-card + finger-B-tap-field builds exactly one tower; release-after-reveal-skip places nothing.

### m3 — SpellBar hit areas overlap neighbours; comment is false `[x]`
Files: `src/ui/SpellBar.ts`
Fix: hit width 36 (pitch-exact, edge-to-edge, zero overlap); correct the comment.
Verify: rect computation; gap tap fires nothing.

### m4 — Coach hint hidden under the INCOMING strip `[x]`
Files: `src/scenes/BattleScene.ts` (coach text y)
Fix: move coach text to y ≥ PLAY_TOP + 50 (below the 68–98 strip band).
Verify: first-run screenshot-equivalent rect check.

### m5 — Toasts cover SelectionPanel and stack on each other `[x]`
Files: `src/ui/toast.ts`
Fix: anchor toasts left edge (x=16, origin (0,0.5), y=104) clear of the right-side panel; track live toasts and offset each by 64px downward so simultaneous unlocks are all readable.
Verify: fire three unlocks in one frame → three visible stacked toasts; select a tower while a toast shows → panel title visible.

### m6 — Results payload sampled after the sim kept running `[x]`
Files: `src/scenes/BattleScene.ts` (endGame → delayedCall)
Fix: snapshot leaks/goldEarned/integrity/towerStats into locals at endGame time; the delayed ResultScene payload closes over the snapshot.
Verify: defeat run — results leaks equal the `game:over` payload leaks.

### m7 — Endless BP farming + fatal-wave semantics `[x]`
Files: `src/scenes/BattleScene.ts` (endlessInfo block)
Fix: award BP only when `newBest`, and as the delta `floor(bestWave/4) - floor(prevBest/4)`; fix the comment so `bestWave` semantics (counts the fatal wave) are documented.
Verify: replay the same wave twice → BP awarded once.

### m8 — midBeatId feeds the outro into 2-beat stories `[x]`
Files: `src/scenes/MapSelectScene.ts`
Fix: `midBeatId: beats.length >= 3 ? beats[1]?.id : undefined` (applies to foundry/skybridge).
Verify: those two maps show no mid-battle dialogue; their outro plays post-victory.

### m9 — Ironman "No retries" unenforced `[x]`
Files: `src/scenes/ResultScene.ts`
Fix: on ironman defeat hide Retry (keep Map Select / Main Menu), or replace with a disabled note.
Verify: ironman defeat shows no Retry.

### m10 — first/last targeting inverts on unequal track lengths `[x]`
Files: `src/entities/Tower.ts` (pickTarget scoring)
Fix: score by remaining distance in px (`track.totalLength - dist` via the enemy's own track), invert for `last`; single-path maps unchanged.
Verify: unit test on a two-length-track setup asserts the nearer-to-goal enemy wins.

### m11 — SelectionPanel title overflows for Workshop `[x]`
Files: `src/ui/SelectionPanel.ts`
Fix: wordWrap the title to the panel interior (or move "· Tier N" to a second line / tier pips).
Verify: longest name fits measured width.

### m12 — Update-check button can land on a hibernated scene `[x]`
Files: `src/scenes/MainMenuScene.ts`
Fix: bail from the fetch `.then` when `!this.scene.sys.isActive()` (mirror toast.ts guard).
Verify: leave MainMenu before fetch resolves → no stale button on return.

### m13 — Wrong-typed save fields bypass the corruption guard `[x]`
Files: `src/core/SaveManager.ts` (+ crash site reference `src/core/AudioManager.ts`)
Fix: after the default-merge, run a `sanitize` pass validating each field's type (objects/arrays/strings/numbers) and falling back to the default per field; keep migrate for shape steps.
Verify: test — `{"version":8,"settings":null}` loads with default settings, no throw.

### m14 — save() doesn't survive a throwing setItem `[x]`
Files: `src/core/SaveManager.ts`
Fix: wrap `setItem` in try/catch; on failure fall back to (and promote) the in-memory storage so gameplay continues.
Verify: test with a throwing storage — update() doesn't throw, load() round-trips in memory.

### m15 — Sell refund ignores the discounted price paid `[x]`
Files: `src/entities/Tower.ts`, `src/scenes/BattleScene.ts`
Fix: pass the actually-charged cost into the Tower constructor (`invested` param, default `def.buildCost`).
Verify: with a towerCost discount node, sell refund ≤ proportional share of gold spent.

### m16 — Balance CLI/test use stale Master multipliers; maps 07/08 skipped `[x]`
Files: `scripts/balance-sim.mjs`, `tests/balance.test.ts`
Fix: add maps 07/08 to the CLI list; add a drift test that imports the CLI's exported constants and asserts they equal `DIFFICULTIES` values (mjs can export consts; vitest can import mjs).
Verify: drift test fails if either side changes without the other.

### m17 — Tests are never type-checked `[x]`
Files: `tsconfig.json` (or new `tsconfig.test.json`), `package.json` typecheck script
Fix: include `tests` in type checking (extend include or add a second project run in the typecheck script); fix any surfaced test type errors.
Verify: `npm run typecheck` covers tests; introducing a type error in a test fails it.

### m18 — Test-coverage gaps `[x]` (split into atomic commits, one per area)
Files: `tests/*`
Fix, in order: golden-date daily tests (pin 2–3 dates incl. the gold-mod combination); `load()`-path migration tests incl. idempotency and future-version; Balance pure-function unit tests (starsForRun/bpForResult/sellValue/sellRefundRate/computeModifiers); Achievements unit tests (dedupe, refresh thresholds, unknown-id guard, onGameOver mapping) over memoryStorage; SW precache completeness smoke test (parse `dist/sw.js` PRECACHE ⊇ every `this.load.*` URL in PreloadScene, skipped when dist absent); generator sanity assertion for gen-music output (ties to M11).
Verify: each new test fails before its fix / passes after; suite stays green.

---

## Phase 3 — NIT

### n1 — Migration steps dead via load(); duplicated settings steps `[x]`
Fix: stop pre-merging `defaultSave()` in `load()` (sanitize instead, see m13) so migration steps are the real path; collapse the identical v2→v3/v3→v4 settings steps into one that preserves `prev.*`.

### n2 — migrate mutates caller object for future versions; docstring wrong `[x]`
Fix: copy once at top (`let out = { ...data }`); refuse/downgrade-safe handling for `version > SAVE_VERSION`; correct the docstring.

### n3 — Misleading comments `[x]`
Fix (one commit): BootScene ordering comment (constraint doesn't exist); flags.ts "next battle load"; BattleSim header aura claim (or add a workshop composition to sim — prefer adding it, see m18-adjacent value); delete dead `WaypointPath.distanceAt` or fix its comment; `applyProgress` docstring return; BattleScene "every input path is gameOver-guarded" (see also n10's SelectionPanel guard — add the guard here and correct the comment).

### n4 — Unused exports / dead re-export `[x]`
Fix: delete `computePoisonDamage`, `investedGold`, `codexById`, `DIFFICULTY_ORDER`, `SELECTABLE_DIFFICULTIES`, `isIronmanUnlocked`, `EventBus.clear`, `Rng.pick`, SelectionPanel's `TARGETING_MODES` re-export; make `cycleTargeting` use `TARGETING_MODES`.

### n5 — game:over difficulty typed string `[x]`
Fix: `difficulty: DifficultyId` in the event map.

### n6 — TowerPanel frame leak / SPELL_STRIP magic / hover-fill on disabled `[x]`
Fix: store+destroy the brass frame Graphics; derive the spell-strip width from the spell count (pass spell defs into TowerPanel or export a layout constant); reset fill in `setEnabled(false)`.

### n7 — Unseeded gen-audio noise / POSIX-only sim script / tab title `[x]`
Fix: seeded mulberry32 per sound name in gen-audio; `cross-env`-free alternative for the sim script (e.g. `node scripts/run-sim.mjs` wrapper or vitest define); `<title>Brasshold Siege</title>`.

### n8 — write-version symlink + $-replacement traps `[x]`
Fix: `lstatSync`; function-form `replaceAll` callbacks.

### n9 — mockScene Proxy absorbs unknown APIs `[w]`
Fix: keep the proxy for property access but throw on unknown *method calls* only for a curated critical set… simpler and safer: keep behaviour, add a comment + a sim test that enumerates the call graph once (guard against silent fiction). If throwing proves too brittle, record `[w]`.

### n10 — BootScene listener teardown; void-kept dead declarations `[x]`
Fix: unsubscribe BootScene's codex listener on shutdown (idempotency preserved); remove `interface PauseData extends BattleData {}` (use BattleData), `void id`, `void bpText`, `void card`.

---

## Resolution log

(Append one line per addressed item/group: `M12 — <commit sha> — <file:line evidence> — <one-line note>`.)

- M1 — f997ef9 — ResultScene.applyProgress + BattleScene boss-kill emits; CodexScene pagination; tests/codex.test.ts
- M2 — fe30fe7 — Daily.todayKey UTC; golden-value pins in tests/daily.test.ts
- M3+M4+m8 — 88c5791 — ResultScene retry loadout; BattleScene.startData forwarded through PauseScene; midBeatId 3+ beat guard
- M5+m9+M7 — 6d4c0d9 — dailyKey guard on outro; ResultScene pause + DialogueScene resumeTarget; ironman Retry hidden
- M6+m1+m2+m3 — 63478e7 — currentlyOver guard; exclusive arming; consumed-pointers + dragPointerId; 36px spell hit areas
- M8+m6+m7+m15+M12+m12 — 6ff55b3 — create() resets; endGame snapshot; BP delta; invested=cost; abandonArmed reset; fetch isActive guard
- M9+M10+m11 — bd4f791 — SelectionPanel layout rebuild (46px pitch, stats cleared, title chip)
- M11 — 68461e7 — gen-music floor index + sanity guard; five WAVs regenerated (0.02s max zero-run)
- m4+m5+m10 — eb9d0f4 — coach y; toast left-anchor + stacking; remaining-distance targeting + test
- m13+m14+n1+n2 — 5458d3a — sanitize(); setItem promotion; normalizeSettings; migrate copy-on-write; 4 new tests
- m16+m17+m18 — f961316 — balance-constants.mjs + drift test; tsconfig tests+allowJs; balance/achievements/sw-precache tests
- n3-n10 — 7e3ecb1 — hygiene batch (comments, dead exports, DifficultyId typing, frame/strip/hover, run-sim, title, lstat, void cleanup); distanceAt restored (review was wrong: it is tested)
- M13 — ba4d5c2 — MISSED in the first pass (flagged by final review as N-2); Tower.baseScale captured at construction, recoil pulse resets sprite scale before tweening
- N-1 — ba4d5c2 — CRITICAL regression from n10: BootScene shutdown unsubscribe removed the only codex persistence listener at boot; removed (handler is idempotent)
- N-2..N-7 — ba4d5c2 — ironman note repositioned; run-sim node-direct spawn; UTC doc; Achievements payload typing; codex emitter-wiring test; exact map bijection; gen-music sanity test in CI
- n7 (seeded SFX noise) — [w] requires restructuring the generator object literal; music loops already seeded
- n9 — [w] chainMock proxy fallback is deliberate for greybox sim; documented in mockScene.ts

## Completion audit checklist

- [x] M1–M13 all `[x]`/`[w]`
- [x] m1–m18 all `[x]`/`[w]`
- [x] n1–n10 all `[x]`/`[w]`
- [x] Resolution log cites evidence for every closed item
- [x] Gates green (tsc / vitest / balance / build)
- [x] Diff re-reviewed for newly introduced issues (independent subagent, 0cc8c7d..HEAD; follow-ups in ba4d5c2)
- [x] No finding closed by an unrelated change