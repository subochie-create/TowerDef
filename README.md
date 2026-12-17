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

## Project Structure

```
TowerDef/
├── .github/
│   ├── workflows/
│   │   └── ci.yml           # CI: type-check + build on push/PR
│   ├── ISSUE_TEMPLATE/      # bug report / feature request templates
│   └── PULL_REQUEST_TEMPLATE.md
├── public/
│   └── assets/
│       ├── images/          # game art (served as-is, referenced by path)
│       └── audio/           # sound effects & music
├── src/
│   ├── scenes/
│   │   ├── BootScene.ts     # early bootstrap (save data, settings)
│   │   ├── PreloadScene.ts  # asset loading (placeholder textures for now)
│   │   ├── MenuScene.ts     # title screen
│   │   └── GameScene.ts     # gameplay stub — the main work happens here
│   ├── main.ts              # Phaser game entry point & config
│   └── vite-env.d.ts
├── index.html               # Vite HTML entry
├── package.json
├── tsconfig.json
└── vite.config.ts
```

## Roadmap

Full game design and milestones: **[docs/GAME_PLAN.md](./docs/GAME_PLAN.md)** — steampunk campaign "Brasshold Siege": 6 maps (fixed-path + open-field maze), 8 towers, story interludes, dual skill tree, 4 spells, 3 difficulty modes + Ironman.

- [ ] Phase 0: Foundation (data schemas, EventBus, SaveManager, debug overlay)
- [ ] Phase 1: Core combat loop (map 1, greybox)
- [ ] Phase 2: Open field + pathfinding
- [ ] Phase 3: Spells, perks, meta skill tree
- [ ] Phase 4: Story layer
- [ ] Phase 5: Difficulty + Ironman
- [ ] Phase 6: Content & art
- [ ] Phase 7: Polish & ship (GitHub Pages deploy)

## Assets

Drop images/audio into `public/assets/images/` and `public/assets/audio/`, then load them in `src/scenes/PreloadScene.ts`:

```ts
this.load.image('tower', 'assets/images/tower.png');
this.load.audio('shoot', 'assets/audio/shoot.ogg');
```

## License

See [LICENSE](./LICENSE).
