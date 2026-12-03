# First-run setup readiness (issue #182)

MOTIF now has a small setup service in the local server (`server/setup.mjs`).

- `GET /api/setup/status` returns `{ ready, steps[] }`. Each step is `ready`, `pending`, `needs_consent`, `interrupted` or `failed`, with the exact missing piece and the last error.
- `POST /api/setup/run` runs the steps. Body `{ "consent": { "engine": true } }` allows the large download. Safe to call repeatedly: a step that is already done is never touched, an interrupted run is detected from `setup-state.json` and re-run, a failed step can be retried.

Steps:

1. `mcp`: registers MOTIF in the agent the user chose in preferences (`selectedAgent`) only, then checks the MCP handshake and the video tools. It never installs or edits other agents.
2. `engine`: downloads the shared motion engine (about 400 MB) by running the skill's `04b_remotion.sh ... engine`. Needs consent first.

Bundled with the app: the MOTIF server, the MCP script, the video-edit skill and scripts. Downloaded at runtime: the motion engine (version pinned by `video-edit/remotion-shared/package-lock.json`). Update strategy: engine upgrades stay in the skill's own `engine-check` / `engine-upgrade` flow.

Not done in this PR (needs real Windows/macOS): a bundled installer step that runs setup at install time, the Edit button gate, and the setup progress UI (see #183). Tests cover fresh install, already installed, interrupted, retry and the HTTP endpoints (`tests/setup.test.mjs`). The engine installer and the Windows/macOS clean-install acceptance lines are untested here.
