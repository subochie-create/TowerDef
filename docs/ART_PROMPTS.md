# ART_PROMPTS.md — Custom Graphics Prompt Pack

Prompt pack for replacing the Kenney/procedural base art with custom graphics.
Every prompt below is copy-paste ready. Placeholders: prepend **[STYLE]** to every
prompt and append **[NEG]** (or its negative-prompt field) to every generation.

---

## 1. Workflow (ChatGPT / DALL-E)

1. **Vertical slice first.** Generate ONE tower sheet, ONE enemy, ONE tile, ONE
   portrait. Review, pick the look you want, then use that image as the style
   anchor for everything else.
2. **Consistency:** ChatGPT matches styles from references — attach your hero
   image to every generation and say "match this exact style, palette and
   viewpoint". Keep the same chat/thread per family (towers, enemies, …) so the
   model retains context.
3. **Transparency:** current ChatGPT image generation exports transparent PNGs —
   ask for a `transparent background` in every sprite prompt (the green-screen
   fallback in [STYLE] is only for other tools; if you do get a flat background,
   `keyout` removes it).
4. **Resolution:** generate at ChatGPT's max, then run the post-processing
   pipeline (§15) to downscale, optionally palette-quantize, and cut sheets.
   Downscaling plus quantization is the single most effective way to make mixed
   generations look like one hand.

## 2. Art direction

- **Setting:** Brasshold Siege — Victorian alt-history steampunk siege. An
  engineer militia defends brass railways against the Baron's clockwork army.
- **Mood:** industrial dusk. Warm brass/ember light against cool smog-blue
  shadows. Soot on everything. Handmade, riveted, mechanical.
- **Viewpoint:** strict **top-down orthographic**. No isometric, no 3/4, no
  side view — the railway, walls and current sprites are all top-down, and
  drop-in replacement depends on this.
- **Render feel:** hand-painted game art, chunky readable silhouettes,
  painterly detail with crisp edges, soft baked ambient occlusion where parts
  meet the ground, **no cast shadows** (the game renders its own shadows,
  grading and lighting).

## 3. Locked palette

| Role | Hex |
| --- | --- |
| Brass | `#d9a441` · light `#ffd369` · dark `#8a6a3f` |
| Copper/rust | `#b06a3a` · `#6e4f2f` |
| Iron/steel | `#39415a` · `#6a7484` · `#9aa4b8` |
| Soot | `#17110b` · `#241a12` |
| Patina / signal green | `#4f7a6a` · `#6ab04c` |
| Smog blue | `#2a3550` · `#8292b0` |
| Accents | ember `#ff7a3c` · frost `#9be7ff` · acid `#9ee060` · crimson `#eb4d5b` |
| Paper/cream | `#eaf6f6` · `#cfd8e6` |

## 4. Universal style block & negative

**[STYLE]**

```
hand-painted 2D game sprite, strict top-down orthographic view, Victorian
steampunk, riveted brass and iron, chunky readable silhouette, painterly
detail with crisp edges, soot-stained muted palette with warm brass accents,
soft baked ambient occlusion at contact points, flat even lighting from the
upper left, no cast shadow, centered composition, flat pure-green #00FF00
background
```

(For ChatGPT, end with `transparent background` instead of the green clause —
it exports real alpha. The green clause is the fallback for other tools;
`keyout` removes it afterwards.)

**[NEG]**

```
text, letters, numbers, watermark, signature, logo, isometric, three-quarter
view, side view, perspective, 3D render, photorealistic, photograph, cast
shadow, outline glow, blurry, noisy, cropped, frame, border, multiple
characters unless requested
```

---

## 5. Terrain tiles (seamless)

Midjourney: add `--tile --ar 1:1`. Others: keep "seamless tileable texture" and
**verify tiling** (offset the image by half; regenerate or fix if seams show).
Fallback if a tile won't tile: keep the Kenney seamless tiles for that biome and
use AI art only for feature props on top.

- **Whistleworks courtyard** — `seamless tileable texture, top-down view, worn
  cobblestone courtyard with old brass tram rails set into the stones, soot
  stains, scattered rivets and small gear fragments, gray-brown with warm brass
  glints`
- **Foundry floor** — `seamless tileable texture, top-down view, charred iron
  floor plates with glowing ember-orange seams between the plates, ash and
  cinders, riveted steel, dark charcoal with ember cracks`
- **Aqueduct** — `seamless tileable texture, top-down view, weathered pale
  stone slabs over a water channel, water stains and green patina in the
  cracks, mossy edges, cool blue-gray palette`
- **Skybridge** — `seamless tileable texture, top-down view, riveted iron plank
  decking high above the clouds, pale smog light, faint wood grain beneath the
  planks, cool grays with brass fasteners`
- **Bastion** — `seamless tileable texture, top-down view, dark reinforced
  fortress flooring, heavy iron plates with bolt grids, faded crimson warning
  stripes, soot and oil stains`

In-game size: 64 px tiles. Generate ≥512, downscale.

## 6. Towers (8 sheets × 3 tiers)

Sheet format — generate one image per tower, three variants side by side:

```
character sheet layout: three variants of the same turret side by side on one
image, left to right base / upgraded / elite, identical scale and top-down
view, barrel pointing right, [STYLE]
```

Tier suffix (append to each tower prompt):

```
Base: weathered iron, matte brass, single functional form. Upgraded: adds side
armor plates, polished brass trim, exhaust pipes. Elite: glowing amber energy
core, twin barrels, ornate brass filigree, small pennant.
```

Subjects (barrel always points **right** — the game rotates sprites toward
targets):

| Tower | Prompt subject |
| --- | --- |
| Rivet Gun (`rivet`) | compact brass turret, single short rivet-driver barrel, round rivet hopper on the back |
| Steam Cannon (`cannon`) | heavy brass cannon, wide barrel, visible recoil pistons, reinforced iron mount |
| Arc Dynamo (`arc`) | Tesla coil turret, brass coil with copper windings, glass insulator tops, tiny electric arcs between prongs |
| Cryo Vent (`cryo`) | frost turret, brass radiator fins, frosted vents, glass coolant tubes, pale blue mist at the nozzle |
| Chem Sprayer (`chem`) | acid sprayer turret, brass pressure tank with a glass flask bubble, corroded nozzle, green drips |
| Long Barrel (`longbarrel`) | railgun turret, slender extended spike barrel with stabilizing struts, precision lens scope |
| Flak Mortar (`flak`) | flak mortar turret, fat short iron mortar tube on a brass swivel mount, shell magazine |
| Clockwork Workshop (`workshop`) | support turret, no weapon, rotating brass gear assembly, flywheel and small steam pipes, warm inner glow |

In-game size: 40×40 textures. Cut each variant out of the sheet (~170 px
square), downscale to 80.

## 7. Enemies (12)

Family header for all ground units:

```
clockwork automaton soldier of the Baron's army, wind-up key on the back,
riveted brass and iron plating, glowing lens eye, [subject]
```

| Enemy | Subject | In-game size |
| --- | --- | --- |
| Sapper Drone (`sapper`) | small round bomber automaton carrying a bomb bundle with a sparking fuse | ~40 px |
| Clockwork Hound (`hound`) | four-legged brass hound, low-slung, amber lens eyes, racing pose | ~36 px |
| Ironclad Walker (`ironclad`) | bipedal armored walker with a plated bulwark front | ~48 px |
| Gearling Swarm (`gearling`) | single tiny one-wheeled gear creature (the swarm spawns many) | ~24 px |
| Steam Skiff (`skiff`, air) | tiny personal airship, wooden hull, brass propeller, goggle windshield | ~40 px |
| Storm Ravn (`raven`, air, boss) | large mechanical crow, storm-blue plating, lightning-etched wings | ~64 px |
| Foreman Grist (`foreman`, boss) | heavy overseer automaton, furnace backpack, rivet-flail arm, brass goggles | ~96 px |
| Foundry Brute (`brute`, boss) | siege automaton with battering-ram fists, ember glow in the chest furnace | ~96 px |
| Aqueduct Warden (`warden`, boss) | gatekeeper automaton carrying a flood-gate shield door, water-stained pale brass | ~96 px |
| Cogsworth (`cogsworth`, boss) | rival arch-automaton, violet lens array, crossed scars on the plating | ~96 px |
| Iron Colossus (`colossus`, boss) | colossal multi-legged fortress walker, cathedral-scale, riveted cathedral gray | ~128 px |
| War Zeppelin Leviathan (`leviathan`, air, boss) | armored war zeppelin, gondola underneath, propellers and gun decks | ~160 px |
| River Dredger (`dredger`, boss) | siege dredger automaton, dragline bucket arm instead of a hand, silt-caked hull, ember floodlight | ~96 px |
| Chronarch (`chronarch`, air, boss) | flying time-automaton oracle, brass clock-face torso with visible escapement, pendulum arms, clock-hand wings | ~128 px |

(The two rows above replace the current reskin fallbacks — `dredger` borrowing
brute art and `chronarch` borrowing leviathan art — so each boss reads as its
own encounter.)

## 8. FX & decals (optional — current procedural FX are decent)

- **Explosion sheet:** `sprite sheet, 6-frame radial explosion sequence, ember
  orange core to soot-gray smoke, top-down, on flat green background`
- **Steam puffs:** `soft painterly steam puff clusters, white-gray, top-down,
  transparent background`
- **Scorch decal:** `irregular dark scorch mark decal, top-down ground stain,
  transparent background`
- **Spawn portal:** `ornate brass gear ring with green energy glow, top-down
  portal, transparent background`
- Frost/acid/spark bursts: keep procedural (they already read well).

## 9. UI kit (do last — current vector UI is coherent)

- **Brass panel 9-slice:** `Victorian brass panel frame for game UI, 9-slice
  layout: riveted corner plates, edge strips, dark iron center field, ornate
  but readable`
- **Button states:** base / hover / pressed / disabled, brass-on-iron.
- **Pressure gauge:** `brass-rimmed pressure gauge dial, cream face, red zone
  arc, needle`
- **Gear node icons:** owned (green-lit), buyable (brass), locked (dim).
- **HP bar frame + rivet strip**, **portrait frame**.
- **Dialogue box skin:** `riveted brass frame around a dark iron plaque with a
  thin cream pinstripe inner border, corner rivets, small gear emblem at the
  speaker chip corner` (replaces the flat rectangle behind dialogue lines)
- **HUD instrument strip:** `horizontal brass instrument panel strip, riveted
  seams, cream gauge faces, small pressure valves at the ends` (backing for
  gold / integrity / wave readouts)
- **Wave-preview strip backing:** same strip family, shorter height, dimmer
  variant with one empty gauge slot per enemy type
- **Achievement trophy:** `small brass trophy icon with a gear engraved on the
  cup, ember highlight, dark iron base` (one icon; tint per rarity in-game)
- **Difficulty badges (4):** tiny brass insignia per mode — artificer (laurel),
  engineer (wrench), master (crossed pistons), ironman (single rivet skull-plate
  motif), each on a dark iron roundel

## 10. Character portraits (5 busts)

```
painted bust portrait for a game dialogue box, Victorian steampunk character,
smoky dark background, warm brass rim light, square composition, [STYLE-minus-topdown]
```

(For portraits drop the "strict top-down" clause — portraits are eye-level.)

| Speaker | Subject | Accent |
| --- | --- | --- |
| Wren Halloway | young chief engineer, flat cap, teal scarf, confident smirk, wrench earring | teal `#4ecca3` |
| Gideon Marlowe | veteran foreman, bowler hat, graying mustache, gold pocket-watch chain | gold `#d9a441` |
| Kestrel | scout-spotter, aviator cap and goggles, windblown hair, blue scarf | sky `#6fc3df` |
| Baron Aldric Thorne | villain, monocle, high-collared crimson coat, gaunt face | crimson `#eb4d5b` |
| Cogsworth | automaton head portrait, violet lens array, scarred plating | violet `#9b6fc3` |

In-game chip is 56×56 — generate 512, downscale to 112 (2×).

## 11. Key art & backdrops

- **Main-menu key art:** `painterly game key art, wide 16:9, the Brasshold gate
  fortress at industrial dusk, a steam locomotive approaching along a brass
  railway, smog sky with ember haze, clockwork silhouettes on the ridge` —
  used dimmed behind the menu.
- **Act cards:** keep procedural (brass-on-dark type reads best).
- **Blueprint menus:** keep procedural (fits the "engineer's blueprints" fiction).

## 12. Act key art (5 sheets, 1280×720)

One wide sheet per campaign act: act-card backdrop, map-select header band and
interlude backdrop (dimmed behind dialogue). Same painterly key-art language as
the main-menu sheet — attach the menu key art as the style anchor. Like the
menu sheet these are eye-level vignettes (no top-down clause).

| Act | Subject |
| --- | --- |
| Act I — The Whistleworks Gate | engineer militia behind brass barricades at the whistleworks gate, first defense locomotive at their back, clockwork vanguard massing on the ridge at dusk |
| Act II — The Foundry Front | foundry floor under siege, glowing furnace doors and crane silhouettes, the aqueduct crossing beyond, ember sparks hanging in the air |
| Act III — The High Crossings | riveted skybridge above a sea of smog, giant king-automata looming through the clouds on the far span |
| Act IV — The Baron's Bastion | Thorne's fortress atop the old guild customs house, the Great Engine's flare pulsing beyond the walls, crimson warning lamps |
| Act V — The Final Ascent | burning river wharves in the foreground, the climb to the clockwork spire at the city's crown, dawn light breaking the smog |

Prompt skeleton: `painterly game key art, wide 16:9, [subject], Victorian
steampunk, soot-stained muted palette with warm brass accents, no text`

## 13. Story outro illustrations & lore plates

**Outro illustrations (5 sheets, 1280×720)** — shown over the results screen on
an act's first campaign clear; the story payoff moments:

| Act | Beat | Subject |
| --- | --- | --- |
| I | The Gate Holds | dawn over the held gate, weary militia saluting on the ramparts, locomotive whistling |
| II | The Crossing Secured | the aqueduct intact at sunrise, both banks lit, patina-green light on the water |
| III | The Kings Fall | a fallen king-automaton half on the skybridge deck, smog parting in light shafts |
| IV | Brasshold Burns Bright | view from the bastion ramparts as the city's Great Engine flares bright over the rooftops |
| V | Brasshold Ticks Again | the restored city, clockwork spire ticking at golden hour, a new locomotive on the rails |

**Lore plates (3 sheets, 640×400)** — codex detail view for the three `lore-*`
entries:

| Entry | Subject |
| --- | --- |
| lore-brasshold | the vertical city of brass, glass and steam built around the Great Engine — full-city establishing shot |
| lore-engine | the city-sized steam heart: cutaway of the engine hall, pistons and light shafts |
| lore-bastion | Thorne's fortress atop the old guild customs house, seen from below, smoke trail close enough to hear the Engine stutter |

Eye-level painterly illustration (portrait/key-art exception to top-down).

## 14. Map thumbnails, spell icons, micro icons

**Map thumbnails (8 sheets, 256×160)** — one painterly vignette per campaign
map for the map-select cards (3/4 view allowed here): whistleworks gate,
foundry floor, aqueduct siege, skybridge crossing, foundry kings arena,
bastion keep, riverside wharves, clockwork spire crown.

**Spell icons (4, 64×64, top-down object style):**

| Spell | Subject |
| --- | --- |
| artillery | brass artillery plotter scope with a falling shell and crosshair, ember trail |
| vent | burst steam pipe blasting a ring of white steam outward |
| overclock | governor gauge with the needle pinned in the red arc, small sparks |
| repair | engineer's wrench crossed with a patched wall plate, green signal glow |

**Micro icons (64×64):** save export/import glyphs — `brass download tray and
upload arrow rivet plates, dark iron roundel` (for the save-export UI);
trophy and difficulty badges are in §9.

## 15. Post-processing pipeline (`scripts/art-process.mjs`)

Pure-Node (no deps), operates on the PNGs ChatGPT exports:

```sh
# downscale to in-game size (keeps aspect when height omitted)
node scripts/art-process.mjs resize   raw.png art/tower_rivet_t0.png 80

# cut a 3-up tower sheet into base/upgraded/elite columns
node scripts/art-process.mjs sheet3   sheet.png art/tower_rivet
#   → art/tower_rivet_t0.png, _t1.png, _t2.png  (then resize each to 80)

# snap to the locked Brasshold palette (the unifier; --keep N retains only
# the N most-used palette colours for a gentler result)
node scripts/art-process.mjs quantize in.png out.png [--keep 12]

# remove a flat background if ChatGPT gave you one instead of alpha
node scripts/art-process.mjs keyout   in.png out.png [--color 00ff00] [--tol 48]

# arbitrary region (e.g. manual sheet cuts)
node scripts/art-process.mjs crop     in.png out.png <x> <y> <w> <h>
```

Suggested targets: towers 80 px, enemies 64 px (bosses 128–192), tiles 128 px,
portraits 112 px, key art 1280×720, act/outro sheets 1280×720, lore plates
640×400, map thumbnails 256×160, spell/micro icons 64 px.

## 16. Integration notes (agent)

- Drop files into `public/assets/art/` named: `tower_<id>_t<0-2>.png`,
  `enemy_<id>.png`, `tile_<biome>.png`, `portrait_<name>.png`, `fx_*.png`,
  `ui_*.png`, `keyart.png`, `keyart_act<1-5>.png`, `outro_act<1-5>.png`,
  `lore_<entry>.png`, `thumb_<mapid>.png`, `spell_<id>.png`.
- Wire loaders in `PreloadScene` + mapping in `src/art/config.ts`.
- **Tinting:** the current pipeline tints grayscale textures with `def.color`.
  Full-color art switches towers to `setTint(0xffffff)` (or a 10–15% tint for
  faction readability); enemies keep status blending via the `base` color map.
- The soot grading + darkness pass will unify painted art with the world —
  keep grading alpha ≤ 0.3 when new art lands.
- **CREDITS.md:** add a line per pack, e.g. *"Generated with <tool+version> by
  <you>, <date>; commercial use per tool ToS; no third-party assets included."*

## 17. Production order

1. **Vertical slice:** Rivet Gun sheet + Sapper Drone + Whistleworks tile +
   Wren portrait → review → lock the style.
2. Tower family (8 sheets) → enemy family (14 incl. dredger/chronarch) →
   terrain (5) → portraits (5).
3. Framing pass: act key art (5) → map thumbnails (8) → spell + micro icons.
4. UI kit (panel/frame/button/dialogue/HUD/trophy/badges).
5. Story pass: outro illustrations (5) → lore plates (3).
6. Optional: FX sheets.
7. Composition pack (§18): decals + landmarks, after the story pass.
8. Hand assets over; integration + re-grading + one commit per family.
9. Overhaul pack (§19): tower component sheets first (rivet + cannon slice),
   then gates → upgrade overlays → props.

## 18. Composition pack (P6 slice 2): ground decals & top-down landmarks

Level-composition pass (VISUAL_PLAN P6): break tile monotony with seeded
ground decals and give each map focal landmark anchors. Everything here ships
behind `textures.exists` guards with procedural fallbacks (canvas-noise decals,
vector landmarks in the existing decoration style), so painted art is an
upgrade, never a blocker. Two rules above all:

- **Viewpoint:** strict top-down orthographic like all in-world scenery (§2).
  Standing signs/billboards are excluded on purpose — they do not read from
  above.
- **Restraint:** these sit *under* units and grading. Muted, low-saturation,
  no value brighter than mid-grey except one small accent per landmark; the
  engine adds contact shadows, so **no cast shadows** in the art.

### 18.1 Ground decals (6 × 256×256, RGBA, transparent)

One irregular stain each, centered, soft feathered edges, **no bounding
shape or container**, no highlights. In-game: 64–160 px, alpha 0.5–0.8,
seeded placement with per-instance rotate/scale. Post-processing: keep smooth
alpha — do **not** palette-quantize decals (banding ruins soft stains).

| File | Subject clause |
| --- | --- |
| `decal_oil` | `irregular oil stain with a faint rainbow-sheen edge, deep brown-black, glossy center` |
| `decal_soot` | `irregular soot scorch mark, matte charcoal black, feathered smoke-like edges` |
| `decal_rust` | `patchy rust bloom on iron, orange-brown flake texture, irregular blob with flaked edges` |
| `decal_grease` | `gear-grease smear, dark olive-black with dragged streak texture, one direction` |
| `decal_scrape` | `worn metal scrape where top paint is removed, pale grey streaks over a darker ground tone` |
| `decal_coolant` | `small puddle of coolant in a floor depression, pale green sheen, soft irregular outline` |

### 18.2 Top-down landmarks (6 × 256×256, RGBA, transparent)

Scenery props that read as silhouettes at ~120–160 px on screen. Riveted
brass/iron/patina palette (§3); at most one small ember or signal-green accent
per piece. Non-blocking decoration in-game; placed off-track by seed.

| File | Subject clause |
| --- | --- |
| `landmark_tank` | `circular riveted iron water tank seen from above, brass banding rings, central hatch wheel, narrow catwalk ring around the rim` |
| `landmark_crane` | `gantry crane from above: long brass boom arm over a dark iron base plate with counterweight block and small cab` |
| `landmark_pipes` | `cluster of three parallel riveted steam pipes of different diameters with flanges and two valve wheels, running diagonally` |
| `landmark_hopper` | `square riveted coal hopper from above with conical top and a small spilled coal pile at one corner` |
| `landmark_gears` | `cluster of three large stopped gears lying in a yard, mixed brass and iron, soot settled in the teeth` |
| `landmark_vents` | `row of three steam vent stacks from above, brass caps with side outlets, soot rings around the bases` |

### 18.3 Vertical slice & order

1. Generate `decal_oil` + `landmark_tank` first; review both against their
   procedural fallbacks in-game (grading, darkness, tile contrast) before the
   rest.
2. Then the remaining four of each family, same thread, hero image attached.
3. Post-process per §15: decals downscale only (smooth alpha); landmarks
   downscale + optional light quantize.

---

## 19. Gameplay visual overhaul pack (Dec 2026)

The Dec 2026 overhaul (readability pass, combat presentation, HUD, path
gates — see `VISUAL_PLAN.md`) closed most gaps **in the engine**: brightness /
contrast retune, tower scale + static mounting plates, directional muzzle
effects, recoil, path studs, mechanical gates, wave gauge, tower-card mini
renders. What remains genuinely insufficient in *art* is collected here.
Everything else in the inventory below ships unchanged; do **not** regenerate
assets listed as retain.

**Delivery update (Dec 19, 2026):** the §19 pack shipped and is integrated —
`towercomp_<id>` component sheets drive `Tower.ts` (static foundation +
rotating body + recoiling barrel, tier overlays from `upg_<id>`), the painted
gates/beacons/fans/valves props are live behind their `exists()` gates, and
the loader + service-worker precache cover all 21 files. The prompts below
remain the record of what was generated and the spec for any future revision.

### 19.1 Asset inventory & classification

| Family | Files | Status | Notes |
| --- | --- | --- | --- |
| Tower single sheets | `tower_<id>_t<0-2>.png` (24) | Existing — retain | Superseded only by §19.2 components; kept as procedural-fallback art |
| Tower component sheets | `towercomp_<id>.png` (8) | New — required — **delivered & wired** | §19.2; foundation/body/barrel frames layered in `Tower.ts` |
| Tower upgrade overlays | `upg_<id>.png` (8) | New — optional — **delivered & wired** | §19.3; tier-2/tier-3 frames over the rotating body |
| Mechanical gates | `gate_entry.png`, `gate_exit.png` (2) | New — optional — **delivered & wired** | §19.4; swap-in via `textures.exists` |
| Enemy sprites | `enemy_<id>.png` (14) | Existing — retain | Silhouettes/materials read well at overhaul scale |
| Biome tiles / grounds | `tile_*.png` (5), `ground_*.png` (12) | Existing — retain | Tile contrast mitigated in-engine (ground-calm wash) |
| Decals / landmarks | `decal_*.png` (6), `landmark_*.png` (6) | Existing — retain | Composition pack (§18) |
| Portraits / key art / outros / lore / thumbs | 5 + 6 + 5 + 3 + 8 | Existing — retain | Story & framing passes |
| Spell icons / micro icons | `spell_*.png` (4), save glyphs (2) | Existing — retain | |
| UI kit | `ui_panel`, `ui_button_*`, `ui_gauge`, `ui_hud`, `ui_dialogue`, `ui_portrait_frame`, `ui_gear_*`, `ui_trophy`, `ui_difficulty_*` | Existing — retain | Overhaul restyled consumers in code, not art |
| FX sheets | `fx_explosion`, `fx_scorch`, `fx_steam` | Existing — retain, **unused** | Procedural FX read better; do not generate substitutes |
| Spawn portal ring | `fx_spawn_portal.png` | Existing — retain | |
| Bundled-unwired spares | `ui_wave_preview`, `ui_save_export`, `ui_save_import` | Existing — retain | Kept for future UI, see VISUAL_PLAN |
| Environment props | `prop_fan`, `prop_valves`, `prop_beacon` (3) | New — optional — **delivered & wired** | §19.5; fan spins, beacons flicker, valves dress roadside |
| **Existing — requires revision** | *(none this pass)* | — | Readability issues were solved by rendering changes, not asset re-cuts |

### 19.2 Tower component sheets (new — required)

One sheet per tower, **three separable components side by side** so the engine
can layer a static foundation under a rotating turret with an independently
recoiling barrel. Today every tower is a single sprite that rotates whole —
including its base plate — which reads as "turret sliding on the floor".

Sheet format (all eight identical except the subject):

```
character sheet layout, three components of one turret side by side on one
image, left to right: static foundation / rotating turret body / barrel
assembly, identical scale and top-down view, barrel of the turret body and of
the barrel assembly pointing right, [STYLE]
```

| Field | Value |
| --- | --- |
| Asset name | Tower component sheet, per tower id (`rivet`, `cannon`, `arc`, `cryo`, `chem`, `longbarrel`, `flak`, `workshop`) |
| Filename / dir | `public/assets/art/towercomp_<id>.png` |
| Category | Gameplay sprite — separable components |
| Status | New — required (priority 4 in the overhaul order) |
| Reason | Single-sheet towers rotate their foundation and cannot recoil a barrel independently; components enable the tower presentation the overhaul spec calls for |
| Perspective | Strict top-down orthographic (§2); no isometric / 3/4 / side |
| Composition | Three columns, equal width, generous padding; column 1 centred, column 2 centred, column 3 pivot at its left edge |
| Materials | Riveted brass / copper / wrought iron per tower role (§3 palette); no gems, no cloth |
| Lighting | Flat, even, from the upper left; no cast shadow (engine renders shadows/grading) |
| Dimensions | Generate ≥1536×512; cut 3 columns (~512 px each), downscale each to 170 px square |
| Background | Transparent (ChatGPT alpha export; green-screen + `keyout` fallback) |
| Anchors | Foundation: sprite centre. Turret body: sprite centre (rotation pivot). Barrel: pivot at left-edge centre + 25 % width; engine rotates around that pivot and offsets it back along its axis for recoil |
| Components | Column 1 foundation must be square-symmetric (any rotation reads as a mounted plate): riveted octagon/circle, brass retaining ring, 4 corner bolts. Column 2 turret body: housing **without barrel**, mounting collar on top. Column 3 barrel assembly: barrel + muzzle + recoil pistons/cylinders along its axis |
| Tiers | Identical across tiers (tiers differ via §19.3 overlays + engine deco); do not bake tier changes into components |
| Negative | [NEG] plus: base plate with turret attached, merged components, drop shadows, baked glow |
| Dependencies | Style anchor: the existing `tower_<id>_t0.png` sheets (attach one per thread) |

Subjects per tower (append to the sheet header; roles mirror the in-game
behaviour):

| Tower | Foundation | Turret body | Barrel assembly |
| --- | --- | --- | --- |
| `rivet` | bolted iron plate, brass ring | compact drum housing, rivet hopper on the back | short twin rivet-driver with cooling ribs |
| `cannon` | heavy octagonal iron mount | brass pressure chamber with gauge dial | wide cannon barrel with recoil pistons + muzzle brake |
| `arc` | round iron base with copper ground straps | coil drum with insulator prongs | none (discharge prongs on the turret) — column 3: spare coil stack |
| `cryo` | frost-ringed steel plate | radiator-fin housing with glass coolant tubes | frost nozzle cone with vapour ports |
| `chem` | corroded iron plate with drip tray | twin chemical tanks with pump | spray lance with corroded nozzle |
| `longbarrel` | reinforced cross-beam mount | slim housing with precision lens scope | long spike barrel with stabilizing struts |
| `flak` | heavy bolted platform with shell magazine | swivel mount with loading cradle | fat short mortar tube with muzzle ring |
| `workshop` | gear-box base plate | rotating brass gear assembly + flywheel | none — column 3: small steam pipe with valve wheel |

### 19.3 Upgrade overlays (new — optional)

`public/assets/art/upg_<id>.png` — one sheet, **two columns**: left = tier-2
add-on, right = tier-3 add-on; 256×256 each, transparent, anchored at the
turret-body centre (drawn over the rotating turret by the engine). Add-ons
must read as *added machinery*, not recolours:

| Tower | Tier-2 add-on | Tier-3 add-on |
| --- | --- | --- |
| `rivet` | side ammo chute | second barrel + brass feed drum |
| `cannon` | side armor plates | larger pressure tank + twin exhaust stacks |
| `arc` | extra capacitor coil | third coil + arcing crown prongs |
| `cryo` | frost intake pipes | twin coolant tanks + vent fins |
| `chem` | second tank | pressurized spray arm + corrosion vents |
| `longbarrel` | barrel shroud | recoil compensators + range finder |
| `flak` | shell magazine rack | twin mortar tubes |
| `workshop` | second gear pair | robotic repair arm + steam manifold |

Perspective/lighting/palette/negatives: identical to §19.2. Optional status:
ship only after §19.2 lands and is reviewed; procedural deco studs/rings cover
the gap until then.

### 19.4 Mechanical gates (new — optional, swap-in wired)

| Field | Value |
| --- | --- |
| Asset names | Entry gate, exit gate |
| Filenames | `public/assets/art/gate_entry.png`, `gate_exit.png` |
| Category | Gameplay sprite — structure |
| Status | New — optional (procedural gate frames ship today; `BattleScene.drawFixedMap` swaps to these when the textures exist) |
| Reason | Painted gate machinery sells the "fortress under attack" fiction at the two moments players watch most |
| Perspective | Strict top-down orthographic |
| Composition | **Square-symmetric** plate (the engine rotates it to the track direction): frame pillars top/bottom/left/right of a clear centre opening; entry carries two green signal lenses, exit two red — lenses may be plain glass, the engine adds the glow |
| Materials | Riveted brass frame, dark iron pillars, weathered stone footing hints at the corners only |
| Lighting / palette | Upper-left flat light; §3 palette |
| Dimensions | 256×256, transparent background; centre opening must stay clear (no baked floor/track) |
| Anchors | Sprite centre = track point; engine scales to `pathWidth + 40` px |
| Negative | [NEG] plus: baked path/railways through the opening, ground texture, doors that would block unit sprites |

### 19.5 Environment props (new — optional)

256×256 transparent, strict top-down, upper-left light, §3 palette; blades /
steam / lamp flicker are animated in-engine, so bake **no motion blur and no
glow**:

| File | Subject clause |
| --- | --- |
| `prop_fan` | `caged axial ventilation fan housing from above, brass rim, iron cage spokes, dark intake behind` |
| `prop_valves` | `cluster of riveted steam pipes with two hand wheels and flanges, faint patina` |
| `prop_beacon` | `warning beacon on a short post from above, amber glass lens, iron hood, bolted base` |

### 19.6 Integration notes (agent)

1. Loader lines to add in `PreloadScene.create` **when the files exist**
   (never load absent files — the loader 404s):
   `towercomp_<id>` (8), `gate_entry`/`gate_exit` (2), `upg_<id>` (8),
   `prop_*` (3). Add the same URLs to the expected-set list in
   `tests/sw-precache.test.ts` so the service-worker precache keeps covering
   them.
2. Component wiring plan (one commit per tower after the vertical slice):
   in `Tower.ts` replace the static `base` graphics with the foundation image
   (depth 4), the rotating `sprite` with the turret-body image (depth 5), and
   add a barrel image (depth 5.5) that rotates with the turret and offsets
   back along its axis on `fire()` recoil; keep the current single-sprite path
   as the fallback while any component is missing (VISUAL_PLAN fallback rule).
3. Gates: no code needed — the swap-in `textures.exists('gate_entry')` branch
   is already in `BattleScene.drawFixedMap`.
4. Post-process per §15 (`sheet3` cuts columns; `resize` each cut); do not
   quantize transparent-edge sprites hard enough to fray the alpha.
5. CREDITS.md: one line per delivered pack, same format as §16.