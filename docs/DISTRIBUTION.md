# Distribution, install and update (issue #185)

## Audit of the current state (from the repo and GitHub Releases)

- Windows: one NSIS installer `MOTIF-Setup-<v>-x64.exe` (per user, shortcuts). x64 only. `npm run dist:win` also still builds a portable exe, although the site retired the portable download (#164).
- macOS: unsigned `.zip` for arm64 and x64 (`identity: null`, no notarization, no dmg). No Mac build runs on CI.
- Mac files live on a separate GitHub release tag (`v0.1.0-mac`), Windows on `v0.1.0`. The site links are pinned to those tags by hand.
- `CURRENT_RELEASE` in `server/releases.mjs` is hard-coded to 0.1.0 and must be edited per release.
- Before this PR the update check compared against the first stable GitHub release only, so the separate `-mac` tag broke the version parse, the current version was hard-coded, and the link pointed at the release list, not at the user's file.
- There is no auto-updater (no `electron-updater`). `publish: github` is set but nothing uses it.
- Signing: none on either platform. Windows SmartScreen and macOS Gatekeeper warn. This is a known limitation, not fixed here.

## What this PR changes

- `/api/updates/check` now reads the real app version from `package.json`, parses `-mac` tags, ignores prereleases, and returns the installer for this OS and CPU (`downloadUrl`), or no link when that file is not attached yet (then it falls back to the release page). Settings shows a Download link.
- `scripts/verify-release-artifacts.mjs <version> [dir] [--platform win|mac|all]`: fails on missing, tiny or wrong-version artifacts, then writes `SHA256SUMS.txt`.
- Tests: `tests/distribution.test.mjs`.

## Release checklist

1. Bump `package.json` version. Update `CURRENT_RELEASE` artifacts and checksums in `server/releases.mjs`.
2. Build on real machines: `npm run dist:win` (Windows), `electron-builder --mac` (macOS, both arches).
3. `node scripts/verify-release-artifacts.mjs <version> release --platform all` must print OK.
4. Upload the files and `SHA256SUMS.txt` to the release. Keep Windows and Mac on the same tag if possible (the update check handles both layouts).
5. Update site download links to the new file names. Confirm each link returns the file and the size matches.
6. Smoke test on a clean Windows 10/11 and a clean macOS (Intel and Apple Silicon): install, first launch, setup readiness (#182), connect an agent, Settings > Updates shows the correct state.
7. Record the SmartScreen / Gatekeeper behaviour in the release notes.

## Update strategy (decision needed)

Current: update check plus a download link, manual install. Proper in-app updates need `electron-updater`, and on macOS they need code signing and notarization (Squirrel.Mac refuses unsigned updates). Not done here: it needs a signing identity and a dependency change. Recommended order: ship signing first, then add `electron-updater` with the existing GitHub provider.

## Not done / untested

No clean Windows or macOS install, launch or update was run. Architecture labels on the download page were not changed. Rollback and failure-state UI for updates is not built.
