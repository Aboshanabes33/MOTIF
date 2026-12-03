#!/usr/bin/env node
// Release gate (issue #185): checks the artifacts in release/ against the expected
// names and CPU targets, then writes SHA256SUMS.txt.
//   node scripts/verify-release-artifacts.mjs <version> [releaseDir] [--platform win|mac|all]
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath, pathToFileURL } from "node:url";

export function expectedArtifacts(version, platform = "all") {
  const win = [`MOTIF-Setup-${version}-x64.exe`];
  const mac = [`MOTIF-${version}-mac-arm64.zip`, `MOTIF-${version}-mac-x64.zip`];
  return platform === "win" ? win : platform === "mac" ? mac : [...win, ...mac];
}

export function verifyArtifacts({ version, releaseDir, platform = "all", minBytes = 1_000_000 }) {
  const problems = [];
  const files = [];
  for (const name of expectedArtifacts(version, platform)) {
    const file = path.join(releaseDir, name);
    if (!fs.existsSync(file)) { problems.push(`missing: ${name}`); continue; }
    const size = fs.statSync(file).size;
    if (size < minBytes) { problems.push(`too small (${size} bytes): ${name}`); continue; }
    const sha256 = crypto.createHash("sha256").update(fs.readFileSync(file)).digest("hex");
    files.push({ name, size, sha256 });
  }
  // A wrong-version file in the folder is how users end up on a stale asset.
  for (const name of fs.existsSync(releaseDir) ? fs.readdirSync(releaseDir) : []) {
    const m = /^MOTIF-(?:Setup-|Portable-)?(\d+\.\d+\.\d+)-/.exec(name);
    if (m && m[1] !== version && /\.(exe|zip|dmg)$/.test(name)) problems.push(`other version in release dir: ${name}`);
  }
  return { ok: problems.length === 0, problems, files };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const args = process.argv.slice(2).filter((a) => !a.startsWith("--"));
  const pIndex = process.argv.indexOf("--platform");
  const platform = pIndex > -1 ? process.argv[pIndex + 1] : "all";
  const version = args[0];
  if (!version) { console.error("usage: verify-release-artifacts.mjs <version> [releaseDir] [--platform win|mac|all]"); process.exit(2); }
  const releaseDir = path.resolve(args[1] || path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "release"));
  const result = verifyArtifacts({ version, releaseDir, platform });
  if (result.ok) {
    fs.writeFileSync(path.join(releaseDir, "SHA256SUMS.txt"), result.files.map((f) => `${f.sha256}  ${f.name}`).join("\n") + "\n");
    console.log(`OK ${result.files.length} artifact(s), SHA256SUMS.txt written`);
  } else {
    console.error(result.problems.join("\n"));
    process.exit(1);
  }
}
