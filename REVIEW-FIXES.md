# Review fixes

This branch closes the confirmed defects from the MOTIF code verification review. Each GitHub issue below lists the root cause, the fix that landed, and the regression coverage that proves it.

| Issue | Fix | Regression coverage |
| --- | --- | --- |
| [#169](https://github.com/Aboshanabes33/MOTIF/issues/169) Brand IDs and timestamp churn | `readPrefs()` now normalizes stored brands without inventing `createdAt`/`updatedAt`; `createBrand()` deletes client-supplied IDs and lets the store allocate one; `PUT /api/prefs` rejects duplicate IDs with `BRAND_ID_DUPLICATE`. | `tests/regressions.test.mjs` — id allocation, stable timestamps across reads, duplicate rejection. |
| [#170](https://github.com/Aboshanabes33/MOTIF/issues/170) Malformed URL crash | URL parsing and `decodeURIComponent` moved inside a guarded block that returns `400 {"error":"Malformed request URL"}`. The request error boundary still handles route errors. | `tests/regressions.test.mjs` — `/api/%` returns 400, then `/api/health` still returns 200. |
| [#171](https://github.com/Aboshanabes33/MOTIF/issues/171) Telemetry after opt-out / transcript upload | PostHog is initialized only from `initializeClientTelemetry()` after the stored preference is known; the dev-mode throw was removed; all renderer captures use `captureAppEvent`; server transcription analytics is gated on `telemetryEnabled` and sends only model/latency/outcome, never transcript text. Server error telemetry sends a code/name rather than the raw message. | Existing telemetry API assertions plus the build exercising the no-env path. |
| [#172](https://github.com/Aboshanabes33/MOTIF/issues/172) Cross-site localhost API requests | Requests are rejected unless the `Host` is loopback, the `Origin` (when present) is loopback, and `Sec-Fetch-Site` is same-origin/same-site/none. JSON routes now require `Content-Type: application/json`. | `tests/regressions.test.mjs` — cross-origin 403, cross-site 403, DNS-rebinding Host 403, `text/plain` body 415. |
| [#173](https://github.com/Aboshanabes33/MOTIF/issues/173) MCP detection and Electron hardening | OpenCode v2 `alreadyConnected` now checks the map that is actually written (`mcp.servers`); Claude Code install detection requires `~/.claude.json` itself instead of its always-present parent; backups get a numeric suffix when the timestamp collides; `will-navigate`/`will-redirect` leave the app origin only through the external browser; `video-edit/**` is unpacked from asar. | `tests/mcp-install.test.mjs` — v2 reinstall, empty-home detection, unique backups. |
| [#174](https://github.com/Aboshanabes33/MOTIF/issues/174) English toasts and ARIA labels in Arabic UI | Brand/project/footage/voice/copied-color toasts, onboarding/agent toasts, and ARIA labels/window-control titles now go through `translate`. The `1–4` shortcut hint matches the implemented shortcuts. Arabic strings were added for every new key. | `npm run build` type-checks all `MessageKey` usages; strings are present in both `en` and `ar`. |
| [#175](https://github.com/Aboshanabes33/MOTIF/issues/175) Project fields and video work paths | `resolution` is normalized to a bounded string on create/update; `aiEdit` scenes, captions, actions, stats and engine are sanitized before storage; `stagePlan`, `writeClipMode`, and `runStage` require work folders inside `$VEB_HOME/projects` (including symlink resolution when the folder exists). | `tests/regressions.test.mjs` — object resolution, malformed scenes/captions, bad patch; `tests/video-agent.test.mjs` — work path outside the projects root. |
| [#176](https://github.com/Aboshanabes33/MOTIF/issues/176) Runtime robustness cleanups | Voice audio supports byte ranges (200/206/416, `Content-Range`, HEAD); static and download containment uses `path.relative`; telemetry log export follows consent; warnings only appear for partial PostHog configuration; `.agents/` is ignored; SVG logos are rejected in the store and the brand dialog; sensitive-key filtering keeps legitimate keys such as `designTokens`. | `tests/regressions.test.mjs` — range/suffix/invalid/HEAD audio, `designTokens` retention, SVG rejection; test suite runs without telemetry warnings. |

## Verification

Run from the repository root:

```bash
npm run build
npm test
node --check server/motif-server.mjs
node --check server/store.mjs
node --check server/mcp-install.mjs
node --check server/video-agent.mjs
node --check server/posthog-ai.mjs
node --check server/posthog-logs.mjs
node --check server/telemetry.mjs
node --check electron/main.mjs
```

Results on this branch:

- `npm run build` — TypeScript project build and Vite production build pass.
- `npm test` — 23/23 tests pass, including the new regression file.
- Runtime spot checks confirm `/api/%` returns 400 without exiting, cross-site bodies are rejected, brand timestamps stay stable, object `resolution` values are normalized, and audio range requests return 206.

## Scope notes

- Brand profiles remain in `prefs.json` through `/api/prefs`; the Library is still the entry point.
- Arabic/English copy and RTL layout are unchanged apart from the newly translated strings.
- No backend, licensing, or product behavior was added beyond the reviewed fixes.
- A browser/DevTools audit was not possible in this environment (no Chromium/Playwright/CDP endpoint); verification used the production build, the Node test suite, and direct HTTP calls.
