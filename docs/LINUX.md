# Linux (x64) build

Status: **built and smoke-tested on one Ubuntu 22.04 container only. Not tested on a real desktop Linux. Do not call it supported yet.**

## Build
```
npm install
npm run dist:linux      # AppImage + DEB into release/
npm run dist:linux:dir  # unpacked folder only
```
Outputs: `MOTIF-<version>-linux-x86_64.AppImage`, `MOTIF-<version>-linux-amd64.deb`. Both are unsigned.

## Run
- AppImage: `chmod +x MOTIF-*.AppImage && ./MOTIF-*.AppImage` (needs FUSE, or run with `--appimage-extract-and-run`). Some distros need `--no-sandbox` when user namespaces are off.
- DEB: `sudo apt install ./MOTIF-*.deb` (the install is the user's own step; MOTIF itself never uses sudo).

## FFmpeg
The Dependency Manager downloads a pinned, checksummed static FFmpeg into `~/.local/share/motif/deps` on first use. No sudo. See `docs/DEPENDENCY-MANAGER.md`.

## What was checked (Ubuntu 22.04 container, Xvfb)
- AppImage and DEB build and the DEB metadata is valid.
- The unpacked app starts, serves the local server, and answers `/api/deps/status` and `/api/video/agent/catalog`.
- A real FFmpeg download, checksum check and encode test passed on Linux (Dependency Manager).

## Not checked
Real desktop session on Ubuntu/Fedora/Arch, Wayland, AppImage on a clean machine without FUSE, DEB install/uninstall, tray and file dialogs, auto-update, ARM64.

## CI validation (draft, not enabled)
No CI workflow is included. A maintainer should add a job that runs `npm run dist:linux` on Ubuntu and uploads the AppImage and DEB as artifacts.
