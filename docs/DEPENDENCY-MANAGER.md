# Dependency Manager

Central place where MOTIF detects, installs, verifies and resumes around external tools (first: FFmpeg for the video agent). Code: `agent-runtime/dependency-manager/`.

Flow: detect (PATH and managed copy) -> resolve (version range from `capabilities/*.json` vs pinned `catalog.json`) -> install (download with resume, SHA-256 check, extract, place) -> verify (real encode + ffprobe test) -> resume the task.

- No sudo or admin rights. Installs go to a user folder (`~/.local/share/motif/deps`, `~/Library/Application Support/MOTIF/deps`, `%LOCALAPPDATA%\MOTIF\deps`; override with `MOTIF_DEPS_HOME`).
- Every download is pinned to a URL and SHA-256. A mismatch is rejected and nothing is installed.
- A build that fails its test run is removed.
- API: `GET /api/deps/status?capability=video-agent`, `POST /api/deps/ensure`.
- Unsupported platform: a plain message asks the user to install FFmpeg themselves.

## Third-party notices
FFmpeg binaries are downloaded by the user's machine at runtime, not bundled. Builds used: johnvansickle.com static (Linux, GPL), gyan.dev essentials (Windows, GPL), evermeet.cx (macOS). See each project for its license terms.
