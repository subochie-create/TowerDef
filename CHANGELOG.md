# Changelog

All notable changes to this project are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).
Version source of truth: `package.json` `version`. Release process and bump
rules: [AGENTS.md](AGENTS.md#commits-versioning-releases).

> History note: releases before v0.19.0 predate this file and were tagged
> without changelog entries; the v0.18.x line was never tagged. That history
> lives in git tags and the commit log and is deliberately not backfilled.

## [Unreleased]

## [0.19.0] - 2026-12-20

Code-review remediation batch (findings R1–R20 from the independent review of
2026-12-19; full log: `docs/history/CODE_REVIEW_REMEDIATION.md`) plus the
battle-UI layout rework of the same cycle.

### Added

- Asset-loading progress indicator (R18).
- Corrupt-save recovery copy kept before discard (R14).
- Partial-tolerant service-worker precache: per-URL install with runtime
  cache-fill instead of all-or-nothing `addAll` (R13).

### Changed

- Single-source `PREP_GOLD` with a drift test pinning the balance-CLI copies
  (R15/R16/R20); documentation drift fixed.
- Change-driven HUD emits, placement-validity memoization, and real panel
  geometry for spell targeting instead of magic numbers (R4/R12/R19).
- Dead-code sweep, verified zero-consumer (R10).
- Tower-card / skill-tree / spell-slot layout rework: measured insets instead
  of estimates, prerequisite names instead of raw node ids.

### Fixed

- Towers could be built on enemy spawn (entry) cells on all four open-field
  maps (R1 — the batch's only P1).
- Tampered saves with `stars > 3` crashed map select via `String.repeat`
  RangeError; save sanitize now range-validates (R2).
- `codex:unlock` fan-out performed a full synchronous save rewrite per enemy
  spawn and dialogue line (R3); codex seen-set is now persisted correctly.
- Same-frame multi-touch could drop a wave's spawn queue (R5); a throwing bus
  handler aborted the remaining handlers and propagated into the game loop
  (R6); boss nameplate could attach to the wrong enemy after a skipped spawn
  (R11).
- Music track did not switch while music volume was 0 (R7); Ironman unlock
  semantics documented to match behavior (R8); daily challenge captured at
  scene create and could launch/record the previous day across UTC midnight
  (R9).

[Unreleased]: https://github.com/subochie-create/TowerDef/compare/v0.19.0...HEAD
[0.19.0]: https://github.com/subochie-create/TowerDef/tree/v0.19.0