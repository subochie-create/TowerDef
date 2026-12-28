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
│   ├── dependabot.yml         # weekly grouped minor/patch dependency updates
│   ├── workflows/ci.yml       # quality gates: build → tests → balance (reused by pages deploy)
│   ├── workflows/pages.yml    # gated GitHub Pages deploy on push to main
│   ├── ISSUE_TEMPLATE/        # bug report / feature request templates
│   └── PULL_REQUEST_TEMPLATE.md
├── docs/                        # GAME_PLAN, CREDITS, HARDENING, active plans
│   └── history/                 # completed plans + review/remediation logs (read-only)
├── public/assets/
│   ├── art/                     # generated art packs (procedural fallbacks in src/art/)
│   └── audio/                   # synthesized SFX & music loops
├── src/
│   ├── core/                    # EventBus, bus, RNG, SaveManager, Difficulty, Balance, Daily, types
│   ├── entities/                # Tower, Enemy, Projectile, Auras
│   ├── pathing/                 # WaypointPath (fixed) + GridPath (A*, maze validation)
│   ├── waves/                   # WaveDirector (spawn scheduling) + endless generator
│   ├── sim/                     # headless battle simulator (balance CLI backend)
│   ├── ui/                      # Hud, TowerPanel, SelectionPanel, SpellBar, DialogueBox, Button
│   ├── scenes/                  # Boot → Preload → MainMenu → MapSelect → Battle → Result
│   │                          # + Pause, SkillTree, Dialogue, Codex, Settings, Achievements, Daily
│   ├── data/                    # ALL content as typed JSON: towers, enemies, spells,
│   │                          # perks, skilltree, maps/, story/, codex
│   └── main.ts
├── tests/                     # vitest unit tests (balance, pathing, waves, saves, data)
├── index.html · package.json · tsconfig.json · vite.config.ts
├── AGENTS.md · CHANGELOG.md · LICENSE (MIT) · README.md
└── .editorconfig · .gitattributes · .gitignore · .nvmrc
```

Operating rules for AI agents & contributors: **[AGENTS.md](./AGENTS.md)** ·
Release history: **[CHANGELOG.md](./CHANGELOG.md)**.

## Roadmap

Full game design and milestones: **[docs/GAME_PLAN.md](./docs/GAME_PLAN.md)** — steampunk campaign "Brasshold Siege": 8 maps (fixed-path + open-field maze), 8 towers, story interludes, dual skill tree, 4 spells, 3 difficulty modes + Ironman.

- [x] Phase 0: Foundation (data schemas, EventBus, SaveManager, debug overlay)
- [x] Phase 1: Core combat loop (Whistleworks Gate, greybox)
- [x] Phase 2: Open field + pathfinding (Foundry Floor maze)
- [x] Phase 3: Spells, perks, meta skill tree
- [x] Phase 4: Story layer (interludes, codex)
- [x] Phase 5: Difficulty + Ironman
- [x] Phase 6a: Campaign content (maps 3–6, bosses, story acts II–IV, procedural SFX, settings)
- [x] Phase 6b: Real art/audio packs + music + final balance pass
- [x] Phase 7: GitHub Pages deploy — live at https://subochie-create.github.io/TowerDef/ (auto-deploys on push to main)

Current build: **full 8-map campaign, all systems, generated art packs + synthesized SFX/music** (procedural fallbacks retained). Run `npm test` for the full vitest system suite (pathing, waves, saves, data integrity, economy floors, scene flow, headless sim).

## Assets

Drop images/audio into `public/assets/art/` and `public/assets/audio/`, then load them in `src/scenes/PreloadScene.ts`:

```ts
this.load.image('tower', 'assets/art/tower.png');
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
