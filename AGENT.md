# AGENT.md

## Repository

MOTIF is a proprietary, local-first desktop studio application built with React 19 + TypeScript (`src/`), a shared Node.js HTTP/SSE server (`server/`), an MCP stdio server (`mcp/`), and Electron (`electron/`). Do not publish or redistribute proprietary implementation details.

## Working conventions

- Prefer existing browser modules, helpers and server route patterns.
- Keep user-facing copy available in Arabic and English.
- Use `/api/prefs` for small desktop-wide settings and `project.json` for project-specific state.
- Never store secrets or API keys in browser settings or source files.
- Preserve existing keyboard, dialog, focus, RTL and breakpoint behavior.
- Make compact, focused changes; do not reformat unrelated generated or minified files.

## Video agent (`agent-runtime/video-agent/`)

MOTIF's video agent is MOTIF's own code. No third-party editing stack is bundled.

- `contract.mjs` defines the job format and the six workflows (trim, reframe, text, loudness, fade, speed).
- `styles.json` is the style catalog (clean, bold, brand-bar). Every parameter has a default and a range.
- `planner.mjs` turns a plain request into a job and reports what it understood.
- `run.mjs` builds one ffmpeg command, renders a new file, and checks it with ffprobe. The source file is never changed.
- `brand.mjs` maps a Brand's colors and name into the styles and keeps text readable.
- FFmpeg comes from the Dependency Manager (`agent-runtime/dependency-manager/`), not from the app bundle.
- MCP: tools `video_agent_status|catalog|plan|run`, resources `motif://video/{catalog,outputs}`, prompt `video_agent`. HTTP: `/api/video/agent/{status,catalog,plan,run}`.

Do not copy code, prompts, styles or assets from other video-editing projects into this folder.

## One-click MCP connect (`server/mcp-install.mjs`)

`POST /api/mcp/install { client }` writes MOTIF into the chosen agent's own config: Claude Desktop, Claude Code, Cursor, Windsurf, VS Code (JSON `mcpServers`/`servers`) and Codex (TOML `[mcp_servers.motif]`). Rules:

- Back up the original file before writing; never edit another server's entry.
- Refuse (422 `INVALID_CONFIG`) instead of clobbering a config that is not valid JSON.
- `POST /api/mcp/uninstall { client }` removes only the `motif` entry.
- UI: **MCP → Connect in one click**, one Add MCP button per agent; manual snippets stay behind an advanced toggle.
- The product name is **MOTIF** everywhere (no "B Studio", no "MOTIF Studio").

Rules for this folder: the skill folder is read-only at runtime, all user data lives in the editing home, and the agent never bypasses a red line because a brand or UI asks it to.

## Brand feature

Brand profiles are global desktop preferences stored in `prefs.json` under the `brands` array.

**A new user starts fresh** — no brands, projects, footage, or voice notes. Never seed demo content automatically. The demo workspace (Qafila + sample projects) exists only behind an explicit opt-in: the **Example** button on the Brands screen (`POST /api/brands/example`, which inserts one editable/deletable Qafila brand and is idempotent), `MOTIF_DEMO=1` (full demo workspace) or `createMotifStore({ demoInit: true })` for internal demos.

Each brand has:

- `id`
- `name`
- `tagline`
- `logo` (small data URL)
- `colors` (up to four hex values)
- `audience`
- `voice`
- `channels`
- `notes`
- `motionStyle` (`calm`, `fast`, `cinematic`, `playful` or empty; optional, exposed in the MCP Brand tools)

Brand logos must be images no larger than 2 MB. The Library UI is the entry point for creating and editing brands.

## Validation

Before finishing a change, run the relevant checks:

```bash
npm run build
npm test
```
