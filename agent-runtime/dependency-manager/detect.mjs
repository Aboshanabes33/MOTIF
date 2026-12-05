import fs from "node:fs";
import path from "node:path";
import { run, parseVersion, platformKey } from "./util.mjs";

const exe = (name, platform) => (platform === "win32" ? `${name}.exe` : name);

/** Where a managed install keeps its binaries. */
export function managedBin(home, depId, name, platform = process.platform) {
  return path.join(home, "bin", depId, exe(name, platform));
}

async function versionOf(cmd, env) {
  const r = await run(cmd, ["-version"], { timeoutMs: 15_000, env });
  if (r.code !== 0) return { ok: false, reason: r.missing ? "missing" : "broken", detail: (r.stderr || r.stdout).slice(0, 200) };
  const first = (r.stdout || r.stderr).split("\n")[0] || "";
  const v = parseVersion(first.replace(/^\S+ version\s*/i, ""));
  return v ? { ok: true, version: v, versionText: v.join(".") } : { ok: false, reason: "unparsable", detail: first.slice(0, 120) };
}

/**
 * Detect OS, architecture and each declared tool. A tool counts as found only if it runs and reports a version.
 * MOTIF-managed copies are preferred; otherwise the system PATH is used (never modified).
 */
export async function detect({ home, dep, platform = process.platform, arch = process.arch, env = process.env, exists = fs.existsSync }) {
  const tools = {};
  for (const name of dep.provides) {
    const managed = managedBin(home, dep.id, name, platform);
    let found = null;
    if (exists(managed)) {
      const v = await versionOf(managed, env);
      found = { source: "managed", path: managed, ...v };
    }
    if (!found || !found.ok) {
      const v = await versionOf(exe(name, platform), env);
      if (v.ok) found = { source: "system", path: exe(name, platform), ...v };
      else if (!found) found = { source: "none", path: null, ...v };
    }
    tools[name] = found;
  }
  return { platform: platformKey(platform, arch), tools };
}
