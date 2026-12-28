# docs/history — completed plans & review records

Read-only historical records. Every document here describes work that is
**finished**; they are kept for provenance and the decision trail, not as
active requirements. If a statement here conflicts with the README,
`docs/GAME_PLAN.md`, `docs/CREDITS.md`, or `docs/HARDENING.md`, the current
doc wins.

| File | Content | Status |
| --- | --- | --- |
| `IMPROVEMENT_PLAN.md` | Post-v0.10.1 staged roadmap (sim, difficulty curve, feel/accessibility, audio identity, onboarding) | Completed — all stages (A–E) implemented |
| `REVIEW_REMEDIATION_PLAN.md` | Three-reviewer consolidated pass, 2026-12-18: 47 findings (M1–M13, m1–m18, n1–n10) + resolution log | Completed — all items addressed/wontfix with reasons |
| `VISUAL_PLAN.md` | Visual overhaul sequencing (Tier 1–3: readability, lighting, weather, cinematics) | Completed |
| `ART_PROMPTS.md` | Art-generation prompt pack + delivery logs — provenance for the current generated art packs (referenced by `docs/CREDITS.md`) | Completed — packs delivered; prompts reusable for future generations |
| `CODE_REVIEW_REMEDIATION.md` | Independent review 2026-12-19: findings R1–R20 + remediation log (released v0.19.0). The review doc itself (`docs/CODE_REVIEW.md`) is intentionally kept untracked | Completed — all R-findings addressed/deferred with recorded reasons |

## Rules

- Do not edit these files, except to fix a broken link.
- New plans live in `docs/` while active; when completed, add a one-line
  status banner at the top and `git mv` them here, then list them in the
  table above. Never delete provenance or remediation records.
- Known open item logged (not fixed) in `CODE_REVIEW_REMEDIATION.md`:
  **SIM-1** — `npm run sim` reports spire unwinnable on Master with the
  `balanced` composition; a gameplay-balance decision, deliberately out of
  review-remediation scope.