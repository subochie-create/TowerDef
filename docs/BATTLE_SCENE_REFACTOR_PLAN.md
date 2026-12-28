# BattleScene.ts — Incremental Refactoring Plan (active)

> **Status: planned, not started.** Evidence-based plan for decomposing
> `src/scenes/BattleScene.ts` (3,826 lines, ~90 private fields, ~75 methods)
> **without changing gameplay behavior**. Every phase below is independently
> implementable, testable, and revertible (one commit each). Do not start a
> phase without the user's explicit go-ahead; do not batch phases.
>
> Line numbers cite the file at v0.19.0 (`3b74640`) — re-verify with the
> section banners (`// ---- visuals`, `// ---- placement`, …) before working.

## 1. Current responsibilities & module boundaries

BattleScene is the battle orchestrator **and** renderer **and** input router
**and** FX system **and** progression glue. Current sections (banner-delimited):

| Section | Lines (approx) | LOC | Responsibility |
| --- | --- | --- | --- |
| imports / types / interfaces | 1–108 | ~108 | `Effect`, `Particle`, `RunStats`, `BattleData`, `DEFAULT_ATMOS` |
| field declarations | 110–264 | ~155 | ~90 private fields, grouped by banner (see §3) |
| `init` / `create` | 266–527 | ~260 | run-config parse, run-state reset, world build (routes/economy/visuals/UI/spells) |
| reveal camera pan | 528–595 | ~68 | pre-wave battlefield reveal |
| **visuals** | 596–1560 | ~965 | ground/composition/framing/gates/decor/train/lightning painting (reads world geometry, writes Graphics only) |
| **events** | 1561–1705 | ~145 | bus + pointer/keyboard routing, HUD refresh, `addGold`, debug overlay (F9/G/N) |
| **placement** | 1706–1896 | ~190 | ghost preview, snap, `canPlaceAt` (R1 entry-cell fix lives here), `tryPlace`, reroute |
| **selection** | 1897–1988 | ~92 | tower select/upgrade/sell, targeting cycle, aura refresh |
| **waves** | 1989–2088 | ~100 | wave button (R5 guard), `startWave`, `spawnEnemy`, portal positions |
| **firing** | 2089–2439 | ~350 | `fire`, chain lightning, `resolveHit`, `applyStatus`, explosions, muzzle FX |
| **spells + shared helpers** | 2440–2915 | ~475 | spell logic (2442–2533) **mixed with** shared FX primitives (`ringEffect`, `burstPuffs`, `addDamage`, `floatText`, `flashLight`, `spawnParticle`, `spawnAmbient`, `deathBurst`, `impactEffect`, banners, boss plates), coach marks (2563–2595), `updateSpellBar` |
| **perks** | 2916–2996 | ~80 | perk offer UI, `applyPerk` (writes economy/combat multipliers) |
| **speed / pause** | 2997–3023 | ~27 | `toggleSpeed`, `pauseGame` |
| **`update` loop** | 3026–3578 | ~550 | per-frame orchestration: director tick, entity updates, particles/ambient/weather/decor animation |
| boss bar / sweep / wave end / end | 3579–3826 | ~248 | `updateBossBar`, `sweepEnemies` (R4 change-driven emits), `checkWaveEnd` (rewards, mid-beat), `endGame` |

Boundary assessment: the section banners are real and disciplined, but several
sections share primitives that live "in passing" inside the spells block —
notably `spawnParticle` (used 24+ times across visuals/firing/spells/loop),
`floatText`, `flashLight`, `addDamage`, `impactEffect`. **The spells section
is therefore not self-contained**, and any extraction plan must treat the
shared FX helpers as their own unit (Phase 4 below).

## 2. Extraction candidates (ranked by independence, not size)

| Candidate | Source | Est. LOC | Coupling (evidence: `this.X` frequency in range) | Module |
| --- | --- | --- | --- | --- |
| PerkController | perks 2916–2996 + perk fields | ~110 | writes `perkMults`, `goldPerSec`, `repairPerWave`, `waveRewardMult`, `integrity`; reads `rng`, `refreshHud` | `src/battle/PerkController.ts` |
| WaveFlowController | waves 1989–2088 | ~100 | `director`(8), `grid`(7), `tracks`(4); reads `map`, `diff`, `gameOver` | `src/battle/WaveFlowController.ts` |
| SelectionController | selection 1897–1988 | ~90 | `selected`(7), `towers`(5), `gold`(5), `selectionPanel`(4) | `src/battle/SelectionController.ts` |
| PlacementController | placement 1706–1896 | ~190 | `grid`(19), `ghost`(11), `placementMemo`(3), `gold`(3), `towers`(2) | `src/battle/PlacementController.ts` |
| FxLayer | helpers inside 2440–2915 (`ringEffect`…`showBanner`) + particle/decal/light state + ambient updates inside `update` | ~450 | provides primitives consumed by firing/spells/loop; owns `particles`, `decals`, `flashLights`, `lightRT`, `glow`, `vignette`, weather/atmo state | `src/battle/FxLayer.ts` |
| SpellController | spell logic 2442–2533 + `hotkeySpell`/`pickSpell`/`updateSpellBar` + spell fields | ~200 | `targetingSpell`(5), `spellCdLeft`(3), `mods`(5); consumes FxLayer | `src/battle/SpellController.ts` |
| CombatResolver | firing 2089–2439 | ~350 | consumes FxLayer primitives (`spawnParticle`(9), `flashLight`(5), `addDamage`(4), `impactEffect`(2)); `resolveHit`/`applyStatus` are near-pure | `src/battle/CombatResolver.ts` |
| VisualsLayer | visuals 596–1560 + decor/lighting/weather fields + ambient part of `update` | ~1,100 | reads `map`(25), `grid`(7), `textures`(9), `add`(21); writes Graphics only; near-zero economy/combat coupling | `src/battle/VisualsLayer.ts` |

**Stays in the scene:** `init`/`create` orchestration, event/input routing
(`bindEvents`/`bindInput`), `update` loop shell, `sweepEnemies`,
`checkWaveEnd`, `endGame`, `toggleSpeed`/`pauseGame`, reveal pan, economy
primitives (`addGold`, `addDamage` aggregation), HUD/panel construction.
Estimated result: **~900–1,100-line orchestrator** (−70%).

## 3. Dependencies & shared state

Field clusters (declaration lines 110–264) and their consumers:

| Cluster | Fields (examples) | Written by | Read by |
| --- | --- | --- | --- |
| A. Run config | `map`, `diff`, `mods`, `endless`, `dailyKey`, `startData`, `tracks`, `grid`, `director` | `init`/`create` | everything |
| B. Entities | `enemies`, `towers`, `projectiles`, `effects`, `fx` | waves/firing/sweep | firing/loop/visuals/UI |
| C. Economy & stats | `gold`, `integrity`, `maxIntegrity`, `leaks`, `goldEarned`, `towerDamage`, `hudGold`/`hudIntegrity`, `waveRewardMult`, `goldPerSec`, `repairPerWave`, `lastRewardedWave` | events(`addGold`)/firing/sweep/checkWaveEnd/perks | HUD, placement, selection, endGame |
| D. FX & render | `particles`, `decals`, `flashLights`, `lightRT`, `glow`, `vignette`, `decalG`, `shadowG`, `envG`, weather/atmo/train/portal state, `bossPlates`, `bannerText`/`bannerSub`, `coachText`, `floatsActive`, `qualityFactor` | Fx helpers, visuals, loop | loop, firing, spells |
| E. Input & UI | `placingId`, `ghost`, `ghostImg`, `selected`, `targetingSpell`, `hud`, `towerPanel`, `selectionPanel`, `spellBar`, `spellDefs`, `spellCdLeft`/`spellCdTotal`, `blasts`, `dragPointerId`, `consumedPointers`, `debugText`/`debugOpen`, `unsubs` | events/placement/selection/spells | events, loop |
| F. Progression/meta | `perkMults`, `perkOffer`, `perkObjects`, `unlockedSpells`, `rng`, `coachStep`, `midBeatId`/`midWave`/`midShown`, `speed`, `gameOver`, `revealing`/`revealTween`, `placementMemo`, `perkSpellCd`, `envGearBoost`, `victoryFxTimer` | perks/spells/checkWaveEnd/speed | firing (mults), loop, endGame |

Design consequence: controllers must **not** reach into each other's fields.
Introduce a typed `BattleContext` (cluster accessors + `fx` + `on()` for bus
subscriptions registered into the scene's `unsubs`) in `src/battle/context.ts`.
The scene owns construction; `create()` rebuilds it every run (see Risk R1).

## 4. Target architecture

```
src/scenes/BattleScene.ts        orchestrator: init/create/update shell,
                                 input routing, sweep/wave-end/endGame
src/battle/context.ts            BattleContext + Fx interfaces (typed views)
src/battle/PlacementController.ts
src/battle/SelectionController.ts
src/battle/WaveFlowController.ts
src/battle/PerkController.ts
src/battle/FxLayer.ts
src/battle/SpellController.ts
src/battle/CombatResolver.ts     resolveHit/applyStatus as near-pure fns
src/battle/VisualsLayer.ts       map painting + ambient/weather animation
```

Rules: mechanical moves only (no logic rewrites inside a phase); controllers
are plain classes constructed with a `BattleContext`; per-frame work stays in
`update()` and delegates (`fx.update(delta)`, `visuals.updateAmbient(delta)`);
no new dependencies; no balance/visual/UX changes.

## 5. Recommended extraction order

| Phase | Content | Why here | Est. |
| --- | --- | --- | --- |
| **0** | Characterization tests only (no moves): scripted-battle assertions in `tests/scene-flow.test.ts` (place via hotkey → start wave → assert gold/integrity/enemy-count invariants; spell cast smoke; perk-offer appearance; battle restart-twice state hygiene). Invariant-based, never exact RNG values (battle `rng` seeds from `Date.now()`) | firing/spells/coach currently have thin direct coverage; build the net before moving logic | ~0.5 d |
| **1** | `PerkController` | smallest cohesive unit; establishes the controller+context pattern | ~2 h |
| **2** | `WaveFlowController`, then `SelectionController` | small, cohesive, good existing test hooks (wave/selection-panel tests) | ~4 h |
| **3** | `PlacementController` (incl. `canPlaceAt`, R1 logic) | cohesive; add the placement-validation matrix test for all 8 maps here | ~4 h |
| **4** | `FxLayer` (shared primitives + particle/light state + ambient updates) | **prerequisite** for phases 5–6: `spawnParticle`/`floatText`/`flashLight`/`addDamage`/`impactEffect` are consumed across sections | ~0.5 d |
| **5** | `SpellController`, then `CombatResolver` (extract `resolveHit`/`applyStatus` as pure functions with injected context) | depends on FxLayer; pure-function extraction makes combat math headlessly unit-testable without jsdom | ~0.5 d |
| **6** | `VisualsLayer` | largest (~1.1k LOC) and most decoupled, but weakest automated coverage (jsdom can't assert pixels) — do last, with `SHOT_DIR` harness runs before/after each step | ~1 d spread |
| (7, optional) | `RunState` module for cluster C + `sweepEnemies`/`checkWaveEnd` | deferred judgment call — revisit only if phases 1–6 go smoothly and the file still hurts | TBD |

Dependencies: 4 → 5 (hard); 0 → everything (safety net); 1–3 establish the
pattern but are mutually independent. Each phase = one commit = one revert.

## 6. Required regression tests per phase

All phases: the four gates (`npm run typecheck`, `npm test`, `npm run balance`,
`npm run build`) — CI now runs them in this order (build before tests, so
`sw-precache` is live).

| Phase | Additional coverage |
| --- | --- |
| 0 | New scene-flow assertions (the net itself) |
| 1 | Perk math: offer → apply → multiplier effects on fire rate/damage/range; restart hygiene |
| 2 | Wave flow: button guard (R5 test exists), spawn counts per wave; selection: upgrade/sell gold deltas (extend `selection-panel`/scene-flow) |
| 3 | Placement matrix over all 8 maps: entry/goal rejection (R1), path-blocking rule, memo invalidation on tower-set change |
| 4 | FxLayer: primitive smoke (spawn/expire/ttl bounds); visual-harness screenshots before/after (`.shots/`) |
| 5 | New headless unit tests for `resolveHit`/`applyStatus`/spell cooldown+radius (no jsdom needed); tower-targeting test still green |
| 6 | Visual-harness screenshot comparison per step; scene-flow unaffected |

Note: `src/sim/BattleSim.ts` reuses the real entity classes but has its own
simplified hit resolution — do **not** rewire the sim to CombatResolver in
this plan (different fidelity contract; open item SIM-1 in
`docs/history/CODE_REVIEW_REMEDIATION.md`).

## 7. Risks & mitigations

| # | Risk | Mitigation |
| --- | --- | --- |
| R1 | **Scene-restart reuse**: instances are reused across restarts; `create()` (L301–327) deliberately resets run-scoped state (`goldEarned`, `floatsActive`, …). A controller holding stale state across restarts reintroduces that bug class | Controllers get `reset(ctx)` called from `create()`; Phase 0 adds a restart-twice hygiene test; never cache display objects across `create()` |
| R2 | Shared primitives entangled with spell logic (spells section is not self-contained) | Hard ordering: FxLayer (Phase 4) before SpellController/CombatResolver (Phase 5) |
| R3 | Phaser object lifetime: Graphics/Text created in `create()` die on shutdown | All display handles live in the scene/ctx, rebuilt per run; controllers are stateless w.r.t. Phaser objects they don't create |
| R4 | Per-frame hot paths (R4/R12 perf fixes: change-driven emits, placement memo) | `update()` keeps its shape; extraction only delegates; no new per-frame allocations; re-run `npm run balance` + spot-check HUD emit behavior |
| R5 | Event-listener leaks / bus isolation (R6 fix) | Controllers subscribe via `ctx.on()` which registers into the scene's `unsubs`; scene-flow bus-isolation test stays green |
| R6 | Visual regressions invisible to jsdom (Phase 6) | `SHOT_DIR=.shots/before|after npx vitest run tests/visual-harness.test.ts` comparison per step; treat pixel drift as a stop condition |
| R7 | Non-determinism: battle `rng` seeds from `Date.now()`; perk sampling varies | Phase 0 tests assert invariants/counts/bounds only; no flaky exact-value assertions (do not add a seed hook as part of this plan) |
| R8 | Scope creep into logic "improvements" | Mechanical-move rule (§4); any fix found mid-phase becomes a separate logged finding, never a silent change (same discipline as the R1–R20 batches) |

## 8. Expected benefits

- **Maintainability:** 3,826 → ~900–1,100 lines in the scene; each subsystem
  becomes a named, reviewable module with a single responsibility; section
  banners become real boundaries.
- **AI-context efficiency:** the most-touched subsystems (spells, placement,
  combat) currently require loading ~3.8k lines for any change; after
  extraction a typical change loads one ~100–350-line controller + the
  context interface (~75–85% less context for those tasks).
- **Testability:** `resolveHit`/`applyStatus`/spell math become headless
  unit tests (the BattleSim pattern) instead of jsdom-only coverage; the
  placement matrix and perk math get direct regression tests.
- **Risk control:** every phase is small, gated, committed, and revertible;
  no phase changes behavior by construction, and phases 1–3 double as a
  dress rehearsal for the pattern before the large Phase 6.

## Non-goals

No gameplay/balance/visual changes; no new features or abstractions beyond
the listed modules; no Phaser 4 / dependency upgrades; no `BattleSim`
rewiring; no big-bang rewrite. If a phase reveals a defect, log it and fix
it separately — do not fold fixes into the move.