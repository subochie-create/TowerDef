# Credits & Licenses

The game's primary art is a **generated Brasshold Siege pack** (see below);
audio and code-generated textures remain self-generated. Kenney CC0 ground
tiles ship as a fallback only. The repository stays license-clean: every
committed asset is listed here.

## Engines & Libraries

| Component | License | Notes |
| --- | --- | --- |
| [Phaser 3](https://phaser.io/) | MIT | Game engine (`package.json` dependency) |
| [Vite](https://vite.dev/) | MIT | Build tooling (dev dependency) |
| [TypeScript](https://www.typescriptlang.org/) | Apache-2.0 | Language (dev dependency) |
| [Vitest](https://vitest.dev/) | MIT | Test runner (dev dependency) |

## Generated art pack (primary)

| Asset | Source | License |
| --- | --- | --- |
| 46 PNGs (`public/assets/art/`): 24 tower tiers, 12 enemy sprites, 5 biome tiles, 5 portraits | Generated with ChatGPT built-in image generation, December 2026, for Ilya Suboch from the project's written art brief (`docs/history/ART_PROMPTS.md`); no third-party art used as image references | Use subject to applicable OpenAI tool terms; commissioned for this project |
| Main-menu key art (`public/assets/art/menu_keyart.png`, 1280×720) | Generated with ChatGPT built-in image generation, December 2026, for Ilya Suboch; downscaled from the 1672×941 original via `scripts/art-process.mjs` | Use subject to applicable OpenAI tool terms; commissioned for this project |
| 37 PNGs, incremental pack (Dec 18, 2026): boss sprites ×2, act key art ×5, act outros ×5, map thumbnails ×8, spell icons ×4, lore plates ×3, trophy + difficulty badges ×5, dialogue/HUD/wave-preview skins ×3, save export/import icons ×2 | Generated with built-in ChatGPT image generation, December 18, 2026, from the project's original design brief and previously generated Brasshold Siege style anchors; no external third-party artwork added (pack `CREDITS.md`, verbatim provenance below) | Use subject to applicable OpenAI tool terms; commissioned for this project |
| 28 PNGs, composition pack (Dec 18, 2026): ground decals ×6, top-down landmarks ×6, optional FX ×4 (portal used; steam/scorch/explosion procedural), UI kit ×12 (panel 9-slice, gauge, portrait frame, gear nodes wired; button states/rivet/hp-frame bundled-unwired) | Generated with built-in ChatGPT image generation, December 18, 2026, from the supplied project brief and previously generated style anchors; no external third-party artwork added (pack `CREDITS.md`, verbatim provenance below) | Use subject to applicable OpenAI tool terms; commissioned for this project |
| 21 PNGs, overhaul §19 pack (Dec 19, 2026): tower component sheets ×8 (foundation/body/barrel frames), upgrade overlays ×8 (tier-2/tier-3 frames), mechanical gates ×2, environment props ×3 | Generated with built-in ChatGPT image generation, December 19, 2026, from the supplied project brief (`docs/history/ART_PROMPTS.md` §19) and previously generated Brasshold Siege style anchors; no external third-party artwork added (pack `CREDITS.md`, verbatim provenance below) | Use subject to applicable OpenAI tool terms; commissioned for this project |

Provenance note from the pack author, verbatim:

> Original Brasshold Siege art pack generated for Ilya Suboch using built-in
> ChatGPT image generation, December 2026. All artwork was generated for the
> project from the user's written art brief and the approved generated visual
> references. No third-party art assets were supplied as image references.
> Use is subject to applicable tool terms.

Provenance note from the incremental pack author, verbatim:

> Brasshold Siege new asset illustrations and sprites — generated with built-in
> ChatGPT image generation by ChatGPT for the project, December 18, 2026.
> Generation followed the supplied original project design brief and previously
> generated Brasshold Siege style anchors. Use subject to applicable OpenAI
> terms. No external third-party artwork was added.

Provenance note from the composition pack author, verbatim:

> Brasshold Siege composition and optional art — generated using built-in
> ChatGPT image generation by ChatGPT for the project, December 18, 2026.
> Generation followed the supplied original project design brief and previously
> generated Brasshold Siege style anchors. Use subject to applicable OpenAI
> terms. No external third-party artwork was added.

Provenance note from the overhaul §19 pack author, verbatim:

> Brasshold Siege gameplay visual overhaul (§19) — generated with built-in
> ChatGPT image generation by ChatGPT for the project, December 19, 2026,
> following the supplied original design brief and existing Brasshold Siege
> art references. Use subject to applicable OpenAI terms; no external
> third-party artwork was added.

Post-processing (downscale/crop/quantize) uses `scripts/art-process.mjs`
(this repo, MIT).

## Third-party assets (fallback only)

| Asset | Source | License |
| --- | --- | --- |
| Ground tiles (`public/assets/art/ground_*.png`, 12 files) | Kenney — *Tower Defense (top-down)* pack, [kenney.nl](https://kenney.nl) | **CC0 1.0** (public domain) |

Used only when a biome tile is missing; the generated pack covers all six
campaign maps. Attribution is appreciated but not required by CC0.

## Self-generated assets

| Asset | Source | License |
| --- | --- | --- |
| Sound effects (`public/assets/audio/*.wav`) | Synthesized by `scripts/gen-audio.mjs` (this repo) | MIT — same as project |
| Music loops (`public/assets/audio/music_act1..5.wav`) | Synthesized by `scripts/gen-music.mjs` (this repo) — one seamless industrial loop per campaign act (96/88/104/112/122 BPM, varied keys & grit), selected by map act | MIT — same as project |
| Fallback textures (procedural towers/enemies, effects) | Generated at runtime in `src/scenes/PreloadScene.ts`; used only when a generated-pack texture is missing | MIT — same as project |
| Fonts | System monospace stack (no font files shipped) | n/a |

To regenerate audio after editing the synth scripts:

```bash
node scripts/gen-audio.mjs
node scripts/gen-music.mjs
```

Sprite-identification tooling (contact-sheet montages for art mapping):
`scripts/png-tools.mjs` (pure-Node PNG decode/montage, Adam7-aware).

## Planned third-party assets (Phase 6 art pass)

When real art lands, every pack must be listed here with its license and source
URL. Preferred: CC0 / public-domain packs (Kenney, OpenGameArt, itch.io free
section). No asset may be committed without a CREDITS.md entry.
