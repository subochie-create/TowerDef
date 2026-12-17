# Tower Defense

A browser-based tower defense game built with [Phaser 3](https://phaser.io/) + [TypeScript](https://www.typescriptlang.org/), bundled with [Vite](https://vite.dev/).

## Quick Start

```bash
npm install     # install dependencies
npm run dev     # start dev server at http://localhost:5173
```

## Scripts

| Command             | Description                              |
| ------------------- | ---------------------------------------- |
| `npm run dev`       | Start Vite dev server with hot reload    |
| `npm run build`     | Type-check, then build for production    |
| `npm run preview`   | Serve the production build locally       |
| `npm run typecheck` | Run TypeScript checks only               |
| `npm run test`      | Unit tests (vitest)                      |
| `npm run balance`   | Balance model report (DPS vs economy)    |
| `node scripts/gen-audio.mjs` | Regenerate SFX WAVs              |
| `node scripts/gen-music.mjs` | Regenerate the music loop          |

## Project Structure

```
TowerDef/
├── .github/
│   ├── workflows/ci.yml       # CI: tests + type-check + build on push/PR
│   ├── ISSUE_TEMPLATE/        # bug report / feature request templates
│   └── PULL_REQUEST_TEMPLATE.md
├── docs/
│   └── GAME_PLAN.md           # full game design, milestones, progress log
├── public/assets/
│   ├── images/                # game art (Phase 6)
│   └── audio/                 # sound effects & music
├── src/
│   ├── core/                  # EventBus, bus, RNG, SaveManager, Difficulty, Balance, types
│   ├── entities/              # Tower, Enemy, Projectile
│   ├── pathing/               # WaypointPath (fixed) + GridPath (A*, maze validation)
│   ├── waves/                 # WaveDirector (data-driven spawn scheduling)
│   ├── ui/                    # Hud, TowerPanel, SelectionPanel, SpellBar, DialogueBox, Button
│   ├── scenes/                # Boot → Preload → MainMenu → MapSelect → Battle → Result
│   │                          # + Pause, SkillTree, Dialogue, Codex
│   ├── data/                  # ALL content as typed JSON: towers, enemies, spells,
│   │                          # perks, skilltree, maps/, story/, codex
│   └── main.ts
├── tests/                     # vitest unit tests (balance, pathing, waves, saves, data)
├── index.html · package.json · tsconfig.json · vite.config.ts
├── .gitignore · .editorconfig · README.md · LICENSE (MIT)
```

## Roadmap

Full game design and milestones: **[docs/GAME_PLAN.md](./docs/GAME_PLAN.md)** — steampunk campaign "Brasshold Siege": 6 maps (fixed-path + open-field maze), 8 towers, story interludes, dual skill tree, 4 spells, 3 difficulty modes + Ironman.

- [x] Phase 0: Foundation (data schemas, EventBus, SaveManager, debug overlay)
- [x] Phase 1: Core combat loop (Whistleworks Gate, greybox)
- [x] Phase 2: Open field + pathfinding (Foundry Floor maze)
- [x] Phase 3: Spells, perks, meta skill tree
- [x] Phase 4: Story layer (interludes, codex)
- [x] Phase 5: Difficulty + Ironman
- [x] Phase 6a: Campaign content (maps 3–6, bosses, story acts II–IV, procedural SFX, settings)
- [ ] Phase 6b: Real art/audio packs + music + final balance pass
- [x] Phase 7: GitHub Pages deploy — live at https://subochie-create.github.io/TowerDef/ (auto-deploys on push to main)

Current build: **full 6-map campaign, all systems, greybox art + synthesized SFX.** Run `npm test` for the system test suite (86 tests).

## Assets

Drop images/audio into `public/assets/images/` and `public/assets/audio/`, then load them in `src/scenes/PreloadScene.ts`:

```ts
this.load.image('tower', 'assets/images/tower.png');
this.load.audio('shoot', 'assets/audio/shoot.ogg');
```

## Deployment

The game is live on **GitHub Pages**: **https://subochie-create.github.io/TowerDef/**

Every push to `main` rebuilds and redeploys automatically via
`.github/workflows/pages.yml` (can also be run manually from the Actions tab).
`vite.config.ts` uses a relative `base`, so the build works from the Pages
subpath. To run it locally instead: `npm run build && npm run preview`.

## License

See [LICENSE](./LICENSE) and [docs/CREDITS.md](./docs/CREDITS.md).
