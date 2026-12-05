import os from "node:os";
import path from "node:path";
import fs from "node:fs";
import crypto from "node:crypto";
import { spawn } from "node:child_process";

export function platformKey(platform = process.platform, arch = process.arch) {
  return `${platform}-${arch}`;
}

/** User-scoped home for managed dependencies. Never a system location. */
export function defaultHome(env = process.env, platform = process.platform, home = os.homedir()) {
  if (env.MOTIF_DEPS_HOME) return env.MOTIF_DEPS_HOME;
  if (platform === "win32") return path.win32.join(env.LOCALAPPDATA || path.win32.join(home, "AppData", "Local"), "MOTIF", "deps");
  if (platform === "darwin") return path.join(home, "Library", "Application Support", "MOTIF", "deps");
  return path.join(env.XDG_DATA_HOME || path.join(home, ".local", "share"), "motif", "deps");
}

/** "7.0.2" or "n7.1-12-gabc" or "9.1" -> [7,0,2]. Returns null when no version is present. */
export function parseVersion(text) {
  const m = String(text || "").match(/(\d+)\.(\d+)(?:\.(\d+))?/);
  return m ? [Number(m[1]), Number(m[2]), Number(m[3] || 0)] : null;
}

export function compareVersions(a, b) {
  for (let i = 0; i < 3; i++) if ((a[i] || 0) !== (b[i] || 0)) return (a[i] || 0) - (b[i] || 0);
  return 0;
}

/** Supports ">=5.0" and "5.x"/"5". Anything else is treated as "must equal". */
export function satisfies(version, range) {
  const v = Array.isArray(version) ? version : parseVersion(version);
  if (!v) return false;
  const r = String(range || "").trim();
  if (!r || r === "*") return true;
  const ge = r.match(/^>=\s*(.+)$/);
  if (ge) return compareVersions(v, parseVersion(ge[1]) || [0, 0, 0]) >= 0;
  const major = r.match(/^(\d+)(?:\.x)?$/);
  if (major) return v[0] === Number(major[1]);
  const want = parseVersion(r);
  return want ? compareVersions(v, want) === 0 : false;
}

export function sha256File(file) {
  return new Promise((resolve, reject) => {
    const h = crypto.createHash("sha256");
    const s = fs.createReadStream(file);
    s.on("error", reject);
    s.on("data", (c) => h.update(c));
    s.on("end", () => resolve(h.digest("hex")));
  });
}

/** Runs a program without a shell. Resolves {code, stdout, stderr}; never rejects for a missing program. */
export function run(cmd, args, { timeoutMs = 30_000, env, cwd } = {}) {
  return new Promise((resolve) => {
    let stdout = "";
    let stderr = "";
    let done = false;
    const finish = (r) => { if (!done) { done = true; clearTimeout(timer); resolve(r); } };
    let child;
    try {
      child = spawn(cmd, args, { env: env || process.env, cwd, stdio: ["ignore", "pipe", "pipe"], windowsHide: true });
    } catch (err) {
      return resolve({ code: -1, stdout: "", stderr: String(err?.message || err), missing: err?.code === "ENOENT" });
    }
    const timer = setTimeout(() => { try { child.kill(); } catch { /* ignore */ } finish({ code: -2, stdout, stderr: stderr + "timeout", timedOut: true }); }, timeoutMs);
    child.stdout.on("data", (c) => { stdout = (stdout + c).slice(-20_000); });
    child.stderr.on("data", (c) => { stderr = (stderr + c).slice(-20_000); });
    child.on("error", (err) => finish({ code: -1, stdout, stderr: String(err?.message || err), missing: err?.code === "ENOENT" }));
    child.on("close", (code) => finish({ code, stdout, stderr }));
  });
}

/** Write a JSON file so a crash never leaves it half written. */
export function writeJsonAtomic(file, data) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = `${file}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2));
  fs.renameSync(tmp, file);
}

export function readJson(file, fallback = null) {
  try { return JSON.parse(fs.readFileSync(file, "utf8")); } catch { return fallback; }
}
