# Build the Windows installer (0.1.1)

Run on a Windows 10/11 PC with Node.js 22 or newer and Git.

1. `git clone https://github.com/Aboshanabes33/MOTIF.git` (or `git fetch`), then `git checkout release/0.1.1`.
2. `npm ci`
3. Copy your own `server/build-config.json` into the repo (it holds the Sentry DSN, it is git-ignored and must never be committed). Without it the build works but has no crash reporting.
4. The production WorkOS client id and Convex URL are already in `.env.production` (public values, not secrets). Do not set `VITE_WORKOS_CLIENT_ID` to the staging id.
5. `npm run dist:win`
6. Output: `release/MOTIF-Setup-0.1.1-x64.exe` (and a portable exe). Both are unsigned: Windows SmartScreen will warn.
7. Send the Setup exe to Hairo, or upload it yourself: `gh release create v0.1.1 release/MOTIF-Setup-0.1.1-x64.exe --title "MOTIF 0.1.1"`.

Do not run the app against production until the Convex production env has been switched to the production WorkOS client id and key (Hairo does that together with publishing).
