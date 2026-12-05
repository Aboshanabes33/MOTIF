import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { run } from "./util.mjs";
import { DepError, MESSAGES } from "./errors.mjs";

/**
 * Real health checks. A successful install step or exit code is not proof.
 * ffmpeg must encode a short test clip and ffprobe must read it back.
 */
const CHECKS = {
  async ffmpeg({ paths, env }) {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "motif-dep-"));
    try {
      const clip = path.join(dir, "probe.mp4");
      const enc = await run(paths.ffmpeg, ["-v", "error", "-f", "lavfi", "-i", "testsrc=duration=0.5:size=96x96:rate=10", "-pix_fmt", "yuv420p", "-y", clip], { timeoutMs: 60_000, env });
      if (enc.code !== 0 || !fs.existsSync(clip)) return { ok: false, detail: `encode failed: ${(enc.stderr || "").slice(0, 160)}` };
      const probe = await run(paths.ffprobe, ["-v", "error", "-show_entries", "format=duration", "-of", "default=nw=1:nk=1", clip], { timeoutMs: 30_000, env });
      const dur = Number(String(probe.stdout).trim());
      if (probe.code !== 0 || !(dur > 0.2)) return { ok: false, detail: `probe failed: ${(probe.stderr || probe.stdout).slice(0, 160)}` };
      return { ok: true };
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  },
};

export async function verifyDependency(depId, ctx) {
  const check = CHECKS[depId];
  if (!check) return { ok: true, skipped: true };
  return check(ctx);
}

export function verifyOrThrow(result) {
  if (!result.ok) throw new DepError("VERIFY", MESSAGES.VERIFY, result.detail || "");
}
