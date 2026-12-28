# Brasshold Siege — Game Plan

> Working title: **Brasshold Siege** (alternates: *Steam & Spire*, *The Iron Baron*)
> A story-driven steampunk tower defense for the browser — Phaser 3 + TypeScript + Vite.

> **Status — v0.19.0 (2026-12-20): campaign complete & shipped.** Phases 0–7 all complete: 8-map campaign (acts I–V, incl. Riverside Docks & Clockwork Spire), 8 towers, dual skill tree, 4 spells, 3 difficulty modes + Ironman, endless/survival mode, daily challenge, achievements; generated art pack + synthesized SFX/music live (provenance in `CREDITS.md`); balance model + CI guards; offline-capable PWA; **live on GitHub Pages** with gated auto-deploy. Remaining: playtest-driven tuning only. Deviations are noted in the Progress section below; completed plans and review records live in `docs/history/`.

---

## 1. Vision & Pillars

Defend **Brasshold**, the last free city of brass and glass, against the rogue Iron Baron's clockwork armada.

1. **Strategic depth** — two map styles (fixed paths *and* open-field maze building) with distinct tactics.
2. **A proper story** — a four-act campaign told through written interludes, characters, and a lore codex.
3. **Player growth** — dual progression: a persistent meta skill tree *plus* per-run perk choices.
4. **Replayability** — three difficulty modes + an unlockable Ironman mode, star-rated maps.

Target: single-player, desktop-first (mouse/keyboard), touch-friendly UI, 60 fps in modern browsers.

---

## 2. Story

### Premise
Brasshold runs on the **Great Engine**, a city-sized steam heart. When it begins to fail, **Baron Aldric Thorne** — a disgraced guild master with an iron fist and a clockwork army — marches on the city, claiming the Engine is his by right. You are **Chief Engineer Wren Halloway**, leftover command of the city guard's defense grid: turrets, dynamos, and whatever you can rig together.

### Cast (placeholder names, easy to change)
| Role | Character | Function |
| --- | --- | --- |
| Protagonist | Wren Halloway, Chief Engineer | Player avatar; dialogue voice, pragmatic and warm |
| Mentor | Gideon Marlowe, retired engineer | Tutorial guidance, comic relief, dies/falls mid-act for stakes |
| Ally | Kestrel, sky-courier pilot | Grants access to artillery spells; evacuation beats |
| Villain | Baron Aldric Thorne, the Iron Baron | Antagonist across all acts |
| Rival | Cogsworth, his clockwork champion | Recurring mini-boss; final-duel flavor |

### Four acts across 6 maps
| # | Act | Map | Type | Hook |
| --- | --- | --- | --- | --- |
| 1 | I — Outskirts | **Whistleworks Gate** | Fixed path | Tutorial: first scouts, basic towers |
| 2 | II — Industry | **Foundry Floor** | Open field | Maze building; protect the worker district |
| 3 | II — Industry | **Aqueduct Siege** | Fixed path, 2 lanes | First fliers (Steam Skiffs) |
| 4 | III — Escalation | **Skybridge** | Open field + air | Ground + air combined arms |
| 5 | III — Escalation | **The Foundry Kings** | Fixed path | Betrayal beat; Gideon's fall; unlock Overclock |
| 6 | IV — Siege | **Great Engine / Baron's Bastion** | Both phases | Final boss: the Iron Colossus + War Zeppelin |

### Delivery
- **Text interludes**: portrait + dialogue box before wave 1, at mid-point, and after the final wave of each map. ~3–6 short exchanges each. Written in `data/story/*.json` — no code changes needed to edit.
- **Lore codex**: entries unlock as you encounter towers, enemies, bosses, and characters. Stored in the save.
- **End cards**: one-line act transitions on the map-select screen (no extra art required beyond map thumbnails).

---

## 3. Core Gameplay

### 3.1 Map types
| | Fixed paths | Open field |
| --- | --- | --- |
| Movement | Authored waypoint tracks | A* pathfinding on a build grid |
| Building | Pre-defined build pads + free tiles | Free placement, grid-snapped |
| Rules | Standard | **Must always leave a valid path** (no full-block) |
| Later maps | Multi-lane | Narrow corridors, chokepoints |

Both types share the same tower/enemy/spell systems. A map is pure data: `type`, paths or build-grid, wave table, story hooks, thumbnail.

### 3.2 Towers (8; first 6 are v1-critical)
| Tower | Role | Notes |
| --- | --- | --- |
| **Rivet Gun** | Cheap single-target, fast | Starter tower |
| **Steam Cannon** | Splash damage | Good vs. clusters, useless vs. fast fliers at low tier |
| **Arc Dynamo** | Chain lightning | Hits air; shines vs. swarms |
| **Cryo Vent** | Slow field | Force multiplier, no damage |
| **Chem Sprayer** | Poison DoT | Bypasses armor |
| **Long Barrel** | Sniper, armor-piercing | Ground only |
| **Flak Mortar** | Anti-air specialist | Stretch goal |
| **Clockwork Workshop** | Support aura: +rate/+range to neighbors | Stretch goal |

Each tower: **3 upgrade tiers** (cost-scaled), sell for 70%. Targeting modes: first / last / closest / strongest.

### 3.3 Enemies
| Enemy | Trait | Counterplay |
| --- | --- | --- |
| Sapper Drone | Baseline ground | Anything |
| Clockwork Hound | Fast, fragile | Slows, splash |
| Ironclad Walker | Flat armor (reduces per hit) | Poison, armor-pierce, big hits |
| Gearling Swarm | Many weak units | Chain/splash |
| Steam Skiff | Flying, ignores path | AA-capable towers only |
| Cogsworth | Mini-boss, heals nearby units | Focus fire, Cryo |
| Map bosses (6) | Escalating mechanics: shields, summons, air escorts | Full kit |

Armor = flat reduction per hit. Resistances: poison %, frost effectiveness.

### 3.4 Economy & lives
- **Gold** (in-run): kill rewards + wave completion bonus. Spend on towers/upgrades/spell cooldowns are free (cooldown-based only).
- **City Integrity** (lives): leaks subtract (bosses subtract more). 0 = defeat.
- **Blueprint Points (BP)** (meta): earned per map by stars; first-clear bonus. Spent in the skill tree.
- **Stars**: ★★★ no leaks · ★★ ≤5 leaks · ★ cleared. BP reward scales with stars; replayable for BP (diminishing after 3★).

### 3.5 Spells (4, cooldown-based, unlocked/upgraded in tree)
| Spell | Effect | Unlock |
| --- | --- | --- |
| **Artillery Strike** | Targeted AoE burst damage | Act I (story-gifted) |
| **Steam Vent** | Cone knockback + brief stun (ground only) | Tree node |
| **Overclock** | +50% tower fire rate in area, 10s | Tree node (story beat in Map 5) |
| **Field Repair** | Restore 3 integrity | Tree node |

Tree nodes reduce cooldowns and boost power/radius. Hotkeys: `Q W E R`.

### 3.6 Skill tree (dual progression)
**Meta tree (persistent, BP-funded, 4 branches, ~20 nodes):**
- **Ordnance** — tower damage/range tiers
- **Engineering** — cheaper builds, better sell refund, +starting gold, wave-bonus interest
- **Artifice** — spell power/cooldown/radius
- **Fortification** — +starting integrity, leak forgiveness (first N leaks per map ignore bosses?) → simpler: +integrity and integrity cap

Free respec (encourages experimentation). Some nodes gated by stars earned.

**Per-run perks (rogue-lite flavor):** after **every 3rd wave** and at **map end**, choose 1 of 3 random perks that last for the current map attempt. Pool of ~15: e.g. "+10% tower damage", "instant free tier-1 upgrade", "next wave pays double", "Cryo slow +15%". Perk pool is data-driven.

### 3.7 Difficulty modes
| Mode | Enemy HP/dmg | Gold | Integrity | Extras |
| --- | --- | --- | --- | --- |
| **Artificer** (easy) | ×0.8 | +30% | 25 | — |
| **Engineer** (normal) | ×1.0 | ×1.0 | 20 | — |
| **Master** (hard) | ×1.3 (HP ×1.3, speed ×1.1) | −20% | 15 | Earlier air rushes, tougher comps |
| **Ironman** | Master rules | Master rules | **1** | No retries: a leak that hits 0 ends the attempt; map must be restarted. Unlocked by beating the Master campaign. |

Mode chosen at campaign start (per save slot); stars/BP earned on easier modes count toward unlocks but Master-gated nodes require Master stars.

---

## 4. Technical Architecture

### 4.1 Scene graph
```
Boot → Preload → MainMenu
MainMenu → { MapSelect, SkillTree, Codex, Settings }
MapSelect → Interlude → Battle ⇄ PauseOverlay → Result → MapSelect/MainMenu
```

### 4.2 Source layout (evolves from current scaffold)
```
src/
├── core/        EventBus, RunState, SaveManager, seeded RNG, AudioManager
├── entities/    Tower, Enemy, Projectile, SpellEffect (pooled, factory-driven)
├── pathing/     WaypointPath (fixed), GridAStar + block-validation (open field)
├── waves/       WaveDirector (data-driven spawn scheduling)
├── ui/          HUD, TowerPanel, SpellBar, DialogueBox, StarRating, TreeUI
├── scenes/      (as above)
└── data/        ← ALL content lives here as typed JSON/TS modules
    ├── towers.json  enemies.json  spells.json  perks.json
    ├── skilltree.json  story/*.json  codex.json
    └── maps/01-whistleworks.json … (paths/grid, waves, hooks, thumbnail)
```

**Principles:** content is data (add a map without touching code); systems emit events (kills, leaks, wave-end) so UI/achievements/story never poll gameplay code; seeded RNG for reproducible debugging.

### 4.3 Quality & tooling
- **Debug overlay** (hidden in prod): god mode, +gold, skip wave, show path grid, FPS.
- **Tests (Vitest)** for pure logic: A* + block validation, wave scheduling, economy math, save migration.
- **Performance:** object pooling for projectiles/enemies; sprite batching; canvas 1280×720 FIT scale; 2× fast-forward toggle from day one.
- **Input:** mouse/keyboard primary (`1-8` tower select, `QWER` spells, `Space` pause, `F` fast-forward); hit targets ≥44px for touch.
- **Saves:** versioned LocalStorage schema with migration stubs; separate slot per difficulty family (normal/master/ironman).

---

## 5. Art & Audio (free/open-licensed)

- **Visuals:** source CC0/CC-BY steampunk-compatible packs (Kenney, OpenGameArt, itch.io free sections). Verify licenses per pack and log them in `docs/CREDITS.md`. Unify style with a single palette pass (brass/copper/oxidized teal/soot) applied during asset prep, not per-sprite.
- **Pipeline:** pick packs → normalize tile/sprite sizes → Phaser texture atlases → swap into `public/assets/`. Greybox placeholders (current stub shapes) stay loadable until an asset lands, so art never blocks code.
- **Audio:** CC0 SFX (Kenney audio, Sonniss GDC packs) + CC-BY/CC0 music (e.g., OpenGameArt steampunk/industrial tracks). Attribution requirements tracked in CREDITS.md.

---

## 6. Milestones

Effort assumes focused part-time work; sizes are T-shirt (S <1 wk, M 1–2 wk, L 3+ wk).

| Phase | Deliverable | Key acceptance criteria | Size |
| --- | --- | --- | --- |
| **0. Foundation** | Conventions, EventBus, SaveManager, debug overlay, data schemas | `npm run test` green; debug commands work | S |
| **1. Core combat loop** | Map 1 (fixed path): 3 towers, 4 enemies, 10 waves, gold/integrity, HUD, win/lose, 2× speed | Full loop playable greyboxed; leak/kill events flow | L |
| **2. Open field + more towers** | Grid A* with no-full-block validation; Map 2; Arc Dynamo, Cryo Vent, Chem Sprayer; flying enemies + AA rules | Maze maps blockable only per rules; air/ground logic tested | L |
| **3. Spells, perks, meta tree** | 4 spells + SpellBar; BP economy; SkillTreeScene; perk choices every 3 waves | Tree persists across sessions; respec works | M |
| **4. Story layer** | DialogueBox + Interlude scene; all 6 maps' story data; codex with unlocks; MapSelect with stars/thumbnails | Campaign playable start→finish with narrative beats | M |
| **5. Difficulty + Ironman** | Mode multipliers, star rules, Ironman unlock/retry rules, balance pass (sim-test economy) | All modes beatable; Ironman verified | M |
| **6. Content & art** | Maps 3–6 + bosses; real asset packs integrated; audio | Visual identity coherent; no placeholder art in v1 | L |
| **7. Polish & ship** | Settings (volume, speed), save migration, CREDITS.md, GitHub Pages deploy, v1.0 tag | CI green; playable end-to-end on Pages; Lighthouse-ish sanity | M |

**Phase gates:** each phase ends with a playable build. Phases 1–3 constitute the MVP greybox — playable, fun, content-poor. Do not start art (Phase 6) before the loop is fun.

---

## 6.1 Progress log

| Phase | Status | Notes / deviations |
| --- | --- | --- |
| 0 — Foundation | ✅ Done | EventBus, seeded RNG, SaveManager (injectable storage + migrations), balance math, WaypointPath + grid A*, JSON data schemas, 40+ unit tests |
| 1 — Core combat loop | ✅ Done | Full loop on Whistleworks Gate: 6 towers, 8 enemy types, targeting modes, splash/chain/slow/poison, stars, 2× speed, debug overlay (F9) |
| 2 — Open field | ✅ Done | Foundry Floor maze with no-full-block validation, A* re-routing live, flying enemies (straight-line), routability tests |
| 3 — Spells/tree/perks | ✅ Done | 4 spells (QWER + click targeting), 17-node skill tree with respec, choose-1-of-3 perks every 3rd wave, BP economy |
| 4 — Story layer | ✅ Done | Interludes (pre-battle), mid-battle beat at halfway wave, outro overlay on victory, codex with unlock hooks, speakers unlock character entries |
| 5 — Difficulty + Ironman | ✅ Done | Artificer/Engineer/Master + Ironman (unlock: full Master campaign); economy floor tests |
| 6 — Content & art | ✅ Done | All 6 campaign maps + 6 bosses + full story (acts I–IV) + 12 procedural SFX + **20s procedural music loop** + settings/volumes + **procedural tower/enemy textures** (silhouettes, boss rings, muzzle flash, recoil) + **8/8 towers** (Flak Mortar, Clockwork Workshop aura) + **Kenney CC0 hybrid art pass** (tower-defense ground tiles + robot-pack enemies, unified by soot grading; see CREDITS.md) |
| 7 — Polish & ship | ✅ Done | Settings ✅, CREDITS ✅, vendor chunk splitting ✅, SHA-pinned actions ✅, **balance model + CI guard** (`npm run balance`, zero critical flags across 6 maps × 2 difficulties) ✅, **Pages live** ✅ (auto-deploy on push to main) |
| 8 — Visual overhaul (v0.8.0) | ✅ Done | Six staged batches, all procedural/data-driven: **(1) motion & juice** — aiming turrets, projectile trails/lofted arcs/per-type impact bursts, enemy walk-bob + hit-flash + debris/scorch deaths, flyer shadows, per-map atmosphere (grading tint, soot/embers/wisps fields, light pools), boss banners + slow-mo + hit-stop, low-integrity vignette; **(2) environment** — seeded decor (barrels/pipes/crates/lamps/welding rig), turning corner gears, cloud bands, aqueduct water shimmer, welding sparks; **(3) UI theme** — brass frames + rivets everywhere, pressure-gauge integrity, ticking gold counter, boss HP bar, skill-tree connector wires + gear badges; **(4) dialogue** — typewriter text, procedural goggled portraits, speaker spotlight; **(5/6) cinematics** — act transition cards, results star-pop + shine sweep + BP roll-up, route-preview toggle (P), smog parallax, skybridge lightning, aqueduct locomotive easter egg |
| 9 — Visual overhaul II (v0.9.0) | ✅ Done | Four staged batches: **(6) silhouettes & animation** — per-tower tier textures (armor/core/flare evolution), enemy scuttle legs + flyer rotor blur, charging spawn portals; **(7) lighting & weather** — darkness-mask lighting pass with punched light holes (lamps/pools/portals/muzzle/blasts), per-map weather (rain+fog+shimmer), battle wear (smoke trails, limping, tower scorch marks); **(8) readability & juice** — floating combat text, rotating brass range ring, boss-kill zoom punch, skippable battlefield-reveal pan; **(9) presentation** — victory/defeat world reactions, particle-quality setting (save v4), blueprint menu backdrops |
| 10 — Generated art pack (v0.10.0) | ✅ Done | 46 custom PNGs (ChatGPT image generation, Dec 2026) integrated as the primary art layer: 24 tower tiers (full-color, 40px footprint), 12 enemy sprites (scaled off source frame size), 5 biome ground tiles, 5 painted dialogue portraits. Procedural textures demoted to fallbacks; Kenney robots removed, Kenney ground kept as fallback. Prompt pack + post-processing tooling in `docs/history/ART_PROMPTS.md` / `scripts/art-process.mjs` |
| 10.1 — Hotfixes (v0.10.1) | ✅ Done | Lighting mask origin pinned to (0,0) (RenderTexture inherits Image's 0.5 origin — the darkness box sat off-centre and light holes erased off-screen); recoil tweens killed before re-add (scale ratchet on fast towers); map-card stars/act text moved out from under the DEFEND button. Runtime version check added so stale tabs get a reload prompt |

**Deviations so far:**
- *Steam Vent* is a **radial** knockback burst (not a cone) — better mouse feel; cone can be revisited in polish.
- *Ironman* = Master rules with **1 integrity, no continues** (a defeat restarts the map; campaign stars/BP are kept).
- ~~Flak Mortar & Clockwork Workshop remain stretch goals~~ — **shipped in v0.7.0** (8/8 towers): Flak Mortar = rapid AA specialist with light splash; Clockwork Workshop = non-attacking support aura (+fire rate/+range to covered towers, best-wins, never stacks).
- Mid-point beats fire once per battle at `ceil(waves/2)`; perks fire on waves 3/6/9 (bastion: 4/7/10).
- Map 6 "hybrid" shipped as an **open-field fortress** (3 breach points, chokepoint walls) ending with dual bosses (Iron Colossus + War Zeppelin Leviathan) rather than literal two-phase maps.
- Audio is **procedurally synthesized** (`scripts/gen-audio.mjs` SFX + `scripts/gen-music.mjs` 20s A-minor industrial loop, zero license risk) instead of downloaded packs.
- Balance is guarded by a **coarse analytical model** (`scripts/balance-model.mjs`, `npm run balance`) rather than full simulation; fine-tuning awaits playtests.
- GitHub Pages is **live** at https://subochie-create.github.io/TowerDef/ — the repo was made public after a full secrets audit (working tree + all git objects clean); auto-deploys on push to `main`.
- The v0.8.0 visual overhaul is **fully procedural / data-driven** (no new asset packs): atmosphere, decor, particles, UI theme and cinematics all derive from map data + seeded RNG, so every map stays license-clean and tunable from JSON.
- v0.9.0 lighting holes are **binary** (Phaser 3.90's `RenderTexture.erase` takes no alpha); soft edges come from the radial light texture and temporal fades from additive flash particles.
- Kenney's side-view boss spritesheet stays **unused** — bosses get procedural legs/rotors instead, keeping the top-down perspective consistent.
- Colorblind-friendly status palette is **deferred** (needs pattern/shader work); the particle-quality setting shipped instead. Tower scorch marks trigger on shots fired (45) as a kill proxy.

---

## 7. Risks & Mitigations

| Risk | Mitigation |
| --- | --- |
| MazeTD blocking exploits / pathing edge cases | Hard no-full-block validation + A* unit tests; fallback: allow only pads near path |
| Balance surface too big (2 map types × 4 modes × tree × perks) | Data-driven tuning + simulation tests for economy; tune on Engineer first |
| Art style incoherence across free packs | One primary pack family; palette grading pass; greybox-first pipeline |
| Scope creep (6 maps, both types, dual trees) | Phase gates above; stretch-goal items (Flak Mortar, Workshop) explicitly deferred |
| Story interruptions hurt pacing | Interludes skippable after first read; short exchanges only |
| Phaser major-version churn | Stay on Phaser 3.90.x for v1; revisit Phaser 4 post-launch |

---

## 8. Definition of Done — v1.0

- [ ] 6 campaign maps (3 fixed-path, 2 open-field, 1 hybrid), each with interludes + boss
- [ ] 8 towers with 3 tiers + targeting modes; 7+ enemy types incl. flying and 6 bosses
- [ ] 4 spells; meta tree (4 branches) + per-run perks; BP/star economy
- [ ] 3 difficulty modes + Ironman unlock; free respec
- [ ] Codex, settings (audio/speed), versioned saves, credits
- [ ] CI green, deployed to GitHub Pages, playable end-to-end at 60 fps
- [ ] `docs/CREDITS.md` complete with all asset licenses

---

*Next step: Phase 0 — define data schemas (`towers.json`, `maps/*.json`, `story/*.json`) and the EventBus/SaveManager skeletons on top of the current Phaser scaffold.*
