# Credits & Licenses

This project ships **no third-party art or audio assets** — everything visual and
audible is generated in code, so the repository stays license-clean while the game
is in its greybox phase.

## Engines & Libraries

| Component | License | Notes |
| --- | --- | --- |
| [Phaser 3](https://phaser.io/) | MIT | Game engine (`package.json` dependency) |
| [Vite](https://vite.dev/) | MIT | Build tooling (dev dependency) |
| [TypeScript](https://www.typescriptlang.org/) | Apache-2.0 | Language (dev dependency) |
| [Vitest](https://vitest.dev/) | MIT | Test runner (dev dependency) |

## Third-party assets

| Asset | Source | License |
| --- | --- | --- |
| Ground tiles (`public/assets/art/ground_*.png`, 12 files) | Kenney — *Tower Defense (top-down)* pack, [kenney.nl](https://kenney.nl) | **CC0 1.0** (public domain) |
| Enemy sprites (`public/assets/art/robot_*.png`, 4 files) | Kenney — *Robot Pack* (top view), [kenney.nl](https://kenney.nl) | **CC0 1.0** (public domain) |

Selected tiles/sprites are copied verbatim; the game applies its own soot-grading
overlay, tints and motifs on top (see `src/art/config.ts`). Attribution is
appreciated but not required by CC0; credited here and in-game via the menu.

All other assets (SFX, music, tower/UI textures) are self-generated — see below.

## Self-generated assets

| Asset | Source | License |
| --- | --- | --- |
| Sound effects (`public/assets/audio/*.wav`) | Synthesized by `scripts/gen-audio.mjs` (this repo) | MIT — same as project |
| Music loop (`public/assets/audio/music.wav`) | Synthesized by `scripts/gen-music.mjs` (this repo) — 20s seamless A-minor industrial loop | MIT — same as project |
| Textures (towers, effects) | Generated at runtime in `src/scenes/PreloadScene.ts` | MIT — same as project |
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
