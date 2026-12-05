import fs from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { sha256File, run } from "./util.mjs";
import { DepError, MESSAGES, classify } from "./errors.mjs";
import { managedBin } from "./detect.mjs";

/** Download with resume. Appends to `dest` from byte `start` when the server honours Range; otherwise restarts. */
export async function defaultDownload(url, dest, { start = 0, onProgress, signal, fetchImpl = fetch } = {}) {
  const res = await fetchImpl(url, { headers: start > 0 ? { Range: `bytes=${start}-` } : {}, redirect: "follow", signal });
  if (!res.ok && res.status !== 206) throw new DepError("OFFLINE", MESSAGES.OFFLINE, `HTTP ${res.status} from download host`);
  const resumed = res.status === 206 && start > 0;
  const total = Number(res.headers.get("content-length") || 0) + (resumed ? start : 0);
  let seen = resumed ? start : 0;
  const out = fs.createWriteStream(dest, { flags: resumed ? "a" : "w" });
  const body = Readable.fromWeb(res.body);
  body.on("data", (c) => { seen += c.length; onProgress?.(seen, total); });
  await pipeline(body, out);
  return seen;
}

/** Unpack with the OS's own tools. No shell, no elevation. */
export async function defaultExtract(archive, dest, kind, platform = process.platform) {
  fs.mkdirSync(dest, { recursive: true });
  let r;
  if (kind === "zip" && platform !== "win32") r = await run("unzip", ["-o", "-q", archive, "-d", dest], { timeoutMs: 600_000 });
  else r = await run("tar", ["-xf", archive, "-C", dest], { timeoutMs: 600_000 });
  if (r.code !== 0) throw new DepError("EXTRACT", MESSAGES.EXTRACT, (r.stderr || r.stdout).slice(0, 300));
}

function insideOf(root, target) {
  const rel = path.relative(root, path.resolve(root, target));
  return rel && !rel.startsWith("..") && !path.isAbsolute(rel);
}

/**
 * Install one pinned artifact (single archive or several parts) for a dependency.
 * Safe to run again at any point: verified downloads are reused, staging is rebuilt, binaries are swapped in atomically.
 */
export async function installArtifact({ home, depId, artifact, platform = process.platform, download = defaultDownload, extract = defaultExtract, onStep, signal }) {
  const parts = artifact.parts || [{ url: artifact.url, sha256: artifact.sha256, size: artifact.size, extract: artifact.extract, binaries: artifact.binaries }];
  const dlDir = path.join(home, "downloads");
  const stageRoot = path.join(home, "staging", `${depId}-${artifact.version}`);
  fs.mkdirSync(dlDir, { recursive: true });
  fs.rmSync(stageRoot, { recursive: true, force: true });
  fs.mkdirSync(stageRoot, { recursive: true });
  const collected = [];

  for (const [i, part] of parts.entries()) {
    const final = path.join(dlDir, `${part.sha256}.${part.extract === "tar" ? "tar.xz" : "zip"}`);
    const partial = `${final}.part`;
    let have = fs.existsSync(final) && (await sha256File(final)) === part.sha256;
    if (!have) {
      fs.rmSync(final, { force: true });
      const start = fs.existsSync(partial) ? fs.statSync(partial).size : 0;
      onStep?.({ step: "download", part: i + 1, of: parts.length, resumedFrom: start });
      try {
        await download(part.url, partial, { start, signal, onProgress: (done, total) => onStep?.({ step: "download", part: i + 1, of: parts.length, done, total }) });
      } catch (err) {
        throw classify(err);
      }
      onStep?.({ step: "verify-download", part: i + 1, of: parts.length });
      const got = await sha256File(partial);
      if (got !== part.sha256) {
        fs.rmSync(partial, { force: true });
        throw new DepError("CHECKSUM", MESSAGES.CHECKSUM, `expected ${part.sha256.slice(0, 12)}, got ${got.slice(0, 12)}`);
      }
      fs.renameSync(partial, final);
    }
    onStep?.({ step: "extract", part: i + 1, of: parts.length });
    const out = path.join(stageRoot, String(i));
    try { await extract(final, out, part.extract); } catch (err) { throw classify(err); }
    const wanted = part.binaries || part.binary || {};
    for (const [name, rel] of Object.entries(wanted)) {
      if (!insideOf(out, rel)) throw new DepError("EXTRACT", MESSAGES.EXTRACT, "archive path escapes staging");
      const src = path.join(out, rel);
      if (!fs.existsSync(src)) throw new DepError("EXTRACT", MESSAGES.EXTRACT, `missing ${rel} in archive`);
      collected.push([name, src]);
    }
  }

  onStep?.({ step: "place" });
  for (const [name, src] of collected) {
    const dest = managedBin(home, depId, name, platform);
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    const tmp = `${dest}.new`;
    try {
      fs.copyFileSync(src, tmp);
      if (platform !== "win32") fs.chmodSync(tmp, 0o755);
      fs.renameSync(tmp, dest);
    } catch (err) {
      fs.rmSync(tmp, { force: true });
      throw classify(err);
    }
  }
  fs.rmSync(stageRoot, { recursive: true, force: true });
  return collected.map(([name]) => managedBin(home, depId, name, platform));
}
