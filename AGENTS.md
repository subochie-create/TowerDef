# AGENTS.md — Operating Guide

Browser tower-defense game ("Brasshold Siege"): Phaser 3 + TypeScript + Vite,
shipped as a static, offline-capable PWA on GitHub Pages. Human-facing overview
and quick start: [README.md](README.md) — not duplicated here. Design source of
truth: [docs/GAME_PLAN.md](docs/GAME_PLAN.md). This file is *how to work in this
repo*.

## Mandatory validation gates

Run after every change batch; all must pass before committing:

```bash
npm run typecheck   # tsc --noEmit over src+tests, strict
npm test            # vitest — CI builds first so the sw-precache check is live
npm run balance     # headless balance model; fails on critical imbalance flags
npm run build       # type-check + vite build + stamps dist/sw.js & version.json
```

`npm run dev` for manual playtesting. Node: [.nvmrc](.nvmrc) is the single
source of truth — the `engines` field in package.json and the `@types/node`
major must match it.

## Repo map (detail: structure tree in README)

- `src/core/` — EventBus + typed bus, SaveManager, Balance, Difficulty, Daily, Rng, feel flags, AudioManager, types
- `src/data/` — **all** game content as typed JSON (towers, enemies, spells, perks, skilltree, maps/, story/, codex, achievements) — the content source of truth
- `src/entities/` `src/pathing/` `src/waves/` — Tower/Enemy/Projectile/Auras · A*/waypoint pathing · WaveDirector + endless generator
- `src/sim/` — headless battle simulator (reuses the real combat classes; balance-CLI backend)
- `src/scenes/` — Phaser flow: Boot → Preload → MainMenu → MapSelect → Battle → Result + Pause/SkillTree/Dialogue/Codex/Settings/Achievements/Daily
- `src/ui/` `src/art/` — Phaser UI components · procedural texture fallbacks
- `scripts/` — asset generators + balance CLI (plain `.mjs`; not covered by tsconfig)
- `tests/` — vitest suites · `docs/` — see Documentation below

## Generated files — never edit outputs

| Artifact | Source of truth |
| --- | --- |
| `dist/**` | `npm run build`; never commit or hand-edit |
| `dist/sw.js`, `dist/version.json` | `public/sw.js` **template** + `package.json` version, stamped by `scripts/write-version.mjs` — edit the template, not the output |
| `__APP_VERSION__` (runtime) | `package.json` version via `vite.config.ts` `define` |
| `.shots/` | visual-harness screenshots (local, ignored) |
| `docs/CODE_REVIEW.md` | intentionally untracked (decision recorded in `docs/history/CODE_REVIEW_REMEDIATION.md`); ignored via `.gitignore` |

## Conventions

- **Content is data.** Tower/enemy/map/spell/perk/wave/story/codex changes go
  in `src/data/**/*.json` (+ types in `src/core/types.ts`), never hardcoded in
  scenes. Integrity guards: `tests/data.test.ts`, `tests/maps.test.ts`.
- **One source per number.** Balance constants live in `src/core/Balance.ts` /
  `src/core/Difficulty.ts`; the CLI copy in `scripts/balance-constants.mjs` is
  pinned by `tests/balance-sync.test.ts`. Do not create a third copy.
- **Save schema.** Persisted-shape changes → bump `SAVE_VERSION` in
  `src/core/SaveManager.ts`, add an idempotent step to `migrate()`, extend
  `tests/save.test.ts`. Saves are type-sanitized on load — never trust raw JSON.
- **Strict TypeScript.** No `any` in new code; `noUnusedLocals`/`noUnusedParameters` are on.
- **Events.** Cross-scene communication via the typed `bus` (`src/core/bus.ts`);
  handlers must not throw (isolation is guaranteed) and must not rely on
  side-effect ordering.
- **Scene restarts.** Phaser reuses scene instances — run-scoped state must be
  reset in `create()` (see the reset block in `BattleScene.create`). New scene
  state follows the same pattern.
- **Don't "fix" the vitest `phaser` alias** in `vite.config.ts` — intentional
  (ships UMD bundle for the jsdom harness).

## Testing

- New logic gets tests in the same commit (`tests/*.test.ts`, vitest + jsdom).
- `tests/sw-precache.test.ts` validates the stamped service-worker precache
  list; it only runs when `dist/sw.js` exists. CI builds before tests; locally
  run `npm run build` first if you touched preload/assets.
- Visual harness (opt-in screenshots):
  `SHOT_DIR=.shots/after npx vitest run tests/visual-harness.test.ts`.
- Battle debug overlay: F9 toggles it; while the overlay is open, G
  (+100 gold), N (next wave), and K (kill all enemies) work.
- Battle RNG seeds from `Date.now()` — tests assert invariants, not exact
  combat values.

## Assets & provenance

- **Hard rule:** every committed art/audio file needs an entry in
  [docs/CREDITS.md](docs/CREDITS.md) (source, license, generation method). No
  exceptions.
- Generated packs live in `public/assets/art|audio/`; regenerate with
  `node scripts/gen-audio.mjs` / `gen-music.mjs` / `gen-icons.mjs`. Raw vendor
  deliveries stay out of the repo (`.art-source/`, ignored). Procedural
  fallbacks live in `src/art/`.

## Documentation — hierarchy & lifecycle

- **Source-of-truth (living, keep current):** `README.md` (overview/quick
  start) · this file (operating rules) · `docs/GAME_PLAN.md` (design intent) ·
  `docs/CREDITS.md` (asset provenance) · `docs/HARDENING.md` (security/
  accessibility decisions + rationale) · `CHANGELOG.md` (releases) · active
  plans directly in `docs/` (currently `docs/BATTLE_SCENE_REFACTOR_PLAN.md`).
- **Historical (read-only records of completed work):** `docs/history/` —
  never treat as active requirements; on conflict, the living docs win.
- **Lifecycle:** create in `docs/` while active → on completion add a one-line
  status banner, `git mv` to `docs/history/`, add an index line there → never
  delete provenance/remediation records. One fact, one home: cross-link, don't
  copy.

## Commits, versioning, releases

- [Conventional Commits](https://www.conventionalcommits.org/):
  `feat|fix|chore|docs|test|refactor|perf|ci(scope): summary`; reference
  finding ids when remediating reviews (`fix(review): R7 — …`).
- Version = `package.json` `version` (single source; stamped into the build).
  Bump on behavior-affecting batches: MINOR for features/content, PATCH for
  fixes.
- Release (**only with explicit user approval**): bump version + `CHANGELOG.md`
  entry (Keep-a-Changelog format) → `chore(release): vX.Y.Z — summary` →
  annotated tag `git tag -a vX.Y.Z -m "…"` → push only when authorized.
  Never backfill or rewrite historical tags (the v0.18.x line was deliberately
  left untagged).
- **Never push, tag, deploy, or change GitHub settings without explicit user
  authorization.**

## Dependencies

- `package-lock.json` is committed; clean environments use `npm ci`. Change
  the lockfile only via `npm install <pkg>` — never by hand.
- Dependabot (`.github/dependabot.yml`): weekly; minor/patch grouped; majors
  arrive as individual PRs for human review; every Dependabot PR must pass the
  CI gates before merge; no auto-merge is configured — keep it that way.

## Scope discipline

- No refactoring beyond the task; no features, flags, or abstractions nobody
  asked for; no gameplay/balance/visual changes unless requested.
- Large refactors require an approved plan first (see
  `docs/BATTLE_SCENE_REFACTOR_PLAN.md` — the standing example).
- If a change reveals a new defect: log it (finding id + doc) and fix it
  separately — never silently expand scope (the discipline used for the
  M/m/n and R1–R20 batches).

## Known traps

- **SIM-1 (open, logged):** `npm run sim` reports spire unwinnable on Master
  with the `balanced` composition — a gameplay-balance decision, out of scope
  for hygiene/review work (`docs/history/CODE_REVIEW_REMEDIATION.md`).
- Vite dev/preview binds `0.0.0.0` intentionally (LAN play —
  `docs/HARDENING.md`).
- CSP is deliberately deferred (`docs/HARDENING.md`) — don't add a meta CSP
  that breaks HMR without reading that rationale first.
- `docs/CODE_REVIEW.md` appears untracked in some checkouts — intentionally
  ignored; do not commit it.