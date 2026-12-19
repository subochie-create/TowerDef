# VISUAL_PLAN.md — Visual Enhancement Plan

Companion to `ART_PROMPTS.md` (prompts) and `REVIEW_REMEDIATION_PLAN.md`
(process discipline). This plan sequences the visual upgrade: what exists,
what's missing, the integration work each family needs, and the top five
enhancements in priority order. **No gameplay or layout redesigns** — art
drops in behind existing procedural fallbacks.

## Principles

1. **Additive, never destructive.** Every family keeps its procedural/kenney
   fallback when the PNG is absent (`textures.exists` checks already do this
   for towers/enemies; new families follow the same pattern).
2. **One commit per family**, gates green (tsc / vitest / balance / build),
   CREDITS line per pack.
3. **Grading discipline:** new painted art sits under the soot-grading and
   darkness passes — keep grading alpha ≤ 0.3 where new art lands.
4. **Viewpoint contract:** gameplay sprites stay strict top-down; the
   documented exceptions are portraits, key art, act/outro sheets, lore
   plates and map thumbnails (eye-level / 3/4 vignettes).
5. **Vertical slice before volume:** one sheet per new family first, review,
   then the rest (ART_PROMPTS §1).

## Inventory

**Exists (committed):** 8 towers × 3 tiers, 14 enemy sprites (2 of them
reskins), 5 biome tiles, 12 grounds, 5 portraits, menu key art (1280×720),
PWA icons (derived from the key art).

**Missing / weak:**
- Per-act key art (5) — act cards + interludes + map-select headers are
  procedural type-on-dark today.
- Story payoff art — 5 outro illustrations, 3 lore plates (codex lore entries
  are text-only).
- Map-select cards are text-only (8 thumbnails missing).
- Spell bar icons are plain colored rectangles; achievements use an emoji.
- UI is procedural vector (brass frames/panels drawn with graphics calls);
  no texture-backed 9-slice kit yet.
- Two bosses still borrow another enemy's sprite (`dredger`→brute,
  `chronarch`→leviathan via `artId`).

## Integration status — Dec 18 incremental pack (37 PNGs)

All 37 files live in `public/assets/art/`; the C1–C5 commits wired 34:

- **Wired:** boss sprites (the `artId` reskin fallbacks are retired — every
  enemy now loads its own file), spell icons, act key art + act outros
  (DialogueScene backdrops), lore plates (codex detail overlay), map
  thumbnails, achievement trophy, difficulty badges, dialogue plate skin
  (DialogueBox plate mode), HUD instrument plaque.
- **Bundled but unwired (spares):** `ui_wave_preview.png` — the fixed
  14-socket rail cannot match the variable-width incoming-count strip; kept
  for a future fixed-roster redesign. `ui_save_export.png` /
  `ui_save_import.png` — awaiting a save export/import UI (P5).
- **Still missing (not in the pack):** the generic 9-slice panel + button
  kit (`ui_panel.png`, `ui_button.png`). P2 stays open for panel/Button/toast
  texture-backing; the delivered skins covered dialogue + HUD instead.

## P6 status — comfort & composition pass (Dec 18)

Slices sequenced after the screenshot review; art-free slices first:

- **Slice 1+3 (tonal pass) — done.** Contact shadows (enemy/tower, flyer
  height cue), one screen-blend cool-shadow lift instead of stacked dimming,
  grading alphas consolidated −0.05 map-wide, small text-contrast lifts.
- **Slice 4 (feedback salience) — done.** Audit first: placement-validity
  tint, range previews, selection rings, tower recoil, enemy walk-bob, gear
  speed variety, lamp flicker and portal pulse already existed. Added: leak
  ring pulses, wave-start banner sweep, boss nameplates.
- **Slice 2 (composition) — done, both halves.** Procedural decals + landmark
  anchors landed first; the painted `decal_*`/`landmark_*` sheets (ART_PROMPTS
  §18, Dec 18 composition pack) swap in via `exists()` and crane joined the
  kind list. Procedural fallback stays forever.
- **Slice 5 (micro-motion) — audited, already in place.** No code needed.
- **Optional FX — selective.** Painted spawn-portal ring wired at every spawn
  point; steam/scorch/explosion stay procedural (plan guidance: don't replace
  working FX; the explosion sheet is an abstract substitute).
- **P2 UI kit — part 1 done.** Panel 9-slice (`drawBrassFrame`), HUD gauge
  face, dialogue portrait frame and skill-tree gear nodes are texture-backed
  with procedural fallbacks. Button states, rivet strip and hp-bar frame are
  bundled-unwired pending a button-state API pass (state-tint consumers need
  audit first).

## Phases

### P1 — Framing pass (identity)
- **Act key art (5 × 1280×720).** Integration: `DialogueScene.showActCard`
  gets a dimmed backdrop per act; `MapSelectScene` header band; interlude
  scrim becomes act art at low alpha. Keys: `keyart_act<1-5>.png`.
- **Map thumbnails (8 × 256×160).** Integration: map-select cards gain a
  left vignette (card layout already reserves a left text column; shift text
  right of the thumb). Keys: `thumb_<mapid>.png`.

### P2 — UI kit pass (ubiquity)
- 9-slice brass panel + frame (`ui_panel.png`), button states
  (`ui_button.png`), dialogue skin (`ui_dialog.png`), HUD instrument strip
  (`ui_hud.png`), wave-strip backing (`ui_wave_strip.png`), trophy
  (`ui_trophy.png`), difficulty badges (`ui_badge_<diff>.png`).
- Integration: `ui/panel.ts` draw helpers become texture-backed 9-slices
  (Phaser `nineslice` game objects); `ui/Button.ts` rectangle → sliced sprite
  with state frames; `DialogueBox` frame; `Hud` strip; `toast.ts` background;
  `AchievementsScene` trophy replaces the emoji; difficulty selector badges.
- Risk: 9-slice insets must match the source art's plate geometry — generate
  the panel with explicit corner/edge sizes in the prompt (ART_PROMPTS §9).

### P3 — Combat readability
- **Unique boss sprites** (`enemy_dredger.png`, `enemy_chronarch.png`).
  Integration wrinkle: `PreloadScene` loads `enemy_${def.artId ?? def.id}` —
  change to "own art first, `artId` fallback", and clear the two `artId`
  reskins once the files land.
- **Spell icons (4 × 64).** Integration: `SpellBar` icon rectangle → image;
  keep the cooldown mask behavior.
- Optional FX sheet (explosion/steam/scorch) only if the procedural FX ever
  stop reading well.

### P4 — Story pass (payoff moments)
- **Outro illustrations (5 × 1280×720).** Integration: the act's final story
  beat renders over its outro sheet (dimmed) instead of the plain scrim;
  beat→act mapping via `map.storyKey`.
- **Lore plates (3 × 640×400).** Integration: codex lore cards open a detail
  overlay showing the plate + text (new small scene state, no layout churn).

### P5 — Stretch
- Difficulty badges everywhere they're referenced (result screen, pause),
  map-select banner strip, save export/import glyphs (with the save-export
  feature if it ships), enemy status-effect icon set (colorblind mode).

## Top five enhancements (priority order)

1. **Act key art + act-card/interlude integration (P1a).** The single biggest
   identity win: every act gets a face. Five images, contained integration.
2. **UI kit 9-slice pass (P2).** Touches every screen every session; turns
   coherent-but-plain vector UI into a crafted brass interface.
3. **Polish-density pack: map thumbnails + spell icons + trophy/badges
   (P1b + P3b).** Small images, constant visibility; removes the last
   "programmer art" tells (text-only cards, rectangle spell icons, emoji
   trophy).
4. **Story outros + lore plates (P4).** Pays off the narrative at its
   emotional peaks and makes the codex feel like an archive.
5. **Unique boss sprites + loader fallback fix (P3a).** Bosses are the
   encounters players remember; two of nine currently look like minions.

## Workflow & gates

- Generate per ART_PROMPTS §1 (vertical slice, style anchor, same-thread
  consistency), post-process per §15 (resize / quantize / keyout).
- Per family: drop PNGs → integration commit → gates → CREDITS line →
  playtest screenshot pass (user channel).
- Fallback rule: if a family's art lands patchy, keep the procedural version
  for that family and revisit — never ship mixed-quality inside one family.

## Non-goals

- No gameplay rebalance, no HUD layout redesign, no new input schemes.
- No cloud/telemetry art pipelines.
- Don't replace working procedural FX unless the sheet is clearly better.

## Overhaul status — Dec 2026 gameplay visual overhaul

A brief-driven overhaul (readability → combat feedback → interface → artwork →
polish) landed on top of P7. Implemented in-engine, procedural-first:

- **Rendering/readability:** grading alphas scaled ×0.72 and darkness ×0.75
  (`art/config.ts` readability constants), cool ambient lift 0.1 → 0.14,
  ground-calm wash over the biome tiles, warmer light pools/lamps. Towers +35%
  sprite presence with static mounting plates; enemies +13%.
- **Paths:** stronger edge/wear/rail contrast, riveted border studs, mechanical
  entry/exit gates (painted swap-in wired via `textures.exists`), faint
  auto route dashes during prep/intermission.
- **Combat:** positional barrel recoil, per-tower muzzle flashes/exhausts
  (steam, vapour, spray, railgun tracer), branching chain lightning with
  discharge flashes, shockwave rings + fragments + smoke on explosions,
  enriched impact styles, gear-shard death bursts, additive projectile cores,
  camera shake on major blasts.
- **Interface:** wave-progression gauge in the top bar, tower-card miniature
  renders (painted art where present), sprite-based placement ghost with
  validity outline + range preview, pulsing selection ring, larger cost/name
  type, bigger spell icons.
- **Ambience:** spinning ventilation fans added to the existing gears/lamps/
  welders/vents field.
- **§19 art pack integrated (Dec 19):** the delivered component sheets drive
  `Tower.ts` as static foundation + rotating body + independently recoiling
  barrel (single-sheet art stays the fallback); tier overlays (`upg_<id>`)
  swap machinery in at tiers 2–3; painted gates, gate beacons (flickering),
  fans (spinning) and valve props are live behind `exists()` gates; muzzle
  flashes and projectile spawns now originate at the true barrel tip. Loader +
  sw-precache cover all 21 files; harness registers the sheet frames by hand
  (jsdom cannot decode PNGs).
- **Validation:** `tests/visual-harness.test.ts` boots the real battle headless
  (jsdom + @napi-rs/canvas, painted packs decoded from `public/assets/art`) and
  writes before/after screenshots to `$SHOT_DIR`. Harness limits: jsdom has no
  font rasteriser, so Text/NineSlice chrome never appears in harness shots —
  UI chrome is validated by the unit suite and browser playtest instead.
- **Artwork:** no existing pack needed re-cutting; the remaining genuine gaps
  (tower foundation/turret/barrel components, painted gates, upgrade overlays,
  env props) are specified in ART_PROMPTS §19 with retain/revise/new
  classifications for the whole inventory.