# Hardening notes — decisions & trade-offs

Records the conscious security/accessibility decisions from the 2026-12-19
code review (`docs/CODE_REVIEW.md`, finding R17). The review found **no actual
vulnerabilities**; these are the hardening items that were evaluated, with
their dispositions.

## CSP — deferred (documented decision)

No `Content-Security-Policy` meta tag yet.

- The game is static, same-origin, and has no HTML injection surface (review
  audit: no `innerHTML` / `eval` / `document.write` / string-`setTimeout`; the
  only DOM write is `textContent` on the fatal-error overlay). Phaser 3.90
  needs no `unsafe-eval`: its only `new Function('return this')` is a guarded
  webpack-global fallback that never executes in browsers, and the `eval(`
  hits are inside comments.
- The real dev obstacle is **not** inline scripts (Vite injects
  `/@vite/client` as an external module) — it is `connect-src 'self'` blocking
  Vite's HMR **WebSocket**, since `'self'` does not match the `ws:` scheme.
  `index.html` is served verbatim in dev, so a strict meta CSP would kill HMR.
- Disposition: deferred until the app loads remote content or gains a
  server-side surface. If adopted, start from:
  `default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline';
  img-src 'self' data: blob:; connect-src 'self' ws:; worker-src 'self';
  manifest-src 'self'; object-src 'none'; base-uri 'self'; form-action 'none'`
  (`ws:` is a mild prod weakening — the app opens no WebSockets in prod) and
  verify dev HMR + prod build + SW offline flow before merging. `frame-ancestors`
  is ignored in meta tags, so clickjacking posture stays as-is.

## Pinch-zoom — kept disabled (accessibility trade-off)

`user-scalable=no` in the viewport meta. This is a fixed-scale canvas game
with no resizable text; WCAG 1.4.4 (text resize) is the trade-off, recorded
as a conscious decision. Revisit if the UI ever becomes DOM/text-based.

## CI token scope — fixed

`ci.yml` now runs with `permissions: contents: read` (least privilege;
`pages.yml` already declared an explicit scope). SHA-pinned actions and
`npm ci` are unchanged.

## Dev-server binding — intentional

Vite dev/preview bind `0.0.0.0` for LAN play (documented in `vite.config.ts`).
Anyone on the LAN can read the dev-served source tree — acceptable for a
home-LAN game; `allowedHosts` stays opt-in via env (good DNS-rebinding
posture), and Vite 7's `fs` protections are current.

## Client-side save trust — out of scope

Achievements/progress are trivially editable via localStorage. Acceptable for
an offline game; no anti-tamper exists or is claimed.

## Observation (not fixed here)

`tests/sw-precache.test.ts` is `skipIf(!dist/sw.js)` and CI runs tests
*before* the build, so the precache-completeness check never actually runs in
CI. Reordering CI (build → test) or adding a source-level check would close
the gap — logged for a future pass.
