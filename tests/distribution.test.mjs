import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { parseVersion, compareVersions, pickUpdate, pickAssetForPlatform } from "../server/releases.mjs";
import { verifyArtifacts } from "../scripts/verify-release-artifacts.mjs";

const gh = (tag, names, prerelease = false) => ({ tag, prerelease, url: `https://example.test/${tag}`, assets: names.map((name) => ({ name, downloadUrl: `https://example.test/${tag}/${name}` })) });

test("versions parse, including platform-suffixed tags", () => {
  assert.deepEqual(parseVersion("v0.1.0-mac"), [0, 1, 0]);
  assert.equal(parseVersion("latest"), null);
  assert.equal(compareVersions("0.1.10", "0.1.9"), 1);
});

test("update check picks the right installer for the OS and CPU, across the separate mac release", () => {
  const releases = [
    gh("v0.1.1", ["MOTIF-Setup-0.1.1-x64.exe"]),
    gh("v0.1.1-mac", ["MOTIF-0.1.1-mac-arm64.zip", "MOTIF-0.1.1-mac-x64.zip"]),
    gh("v0.1.0", ["MOTIF-Setup-0.1.0-x64.exe"]),
    gh("v0.2.0-beta", ["MOTIF-Setup-0.2.0-x64.exe"], true),
  ];
  const win = pickUpdate(releases, { version: "0.1.0", platform: "win32", arch: "x64" });
  assert.equal(win.updateAvailable, true);
  assert.equal(win.latestVersion, "0.1.1");
  assert.match(win.downloadUrl, /MOTIF-Setup-0\.1\.1-x64\.exe$/);
  const arm = pickUpdate(releases, { version: "0.1.0", platform: "darwin", arch: "arm64" });
  assert.match(arm.downloadUrl, /mac-arm64\.zip$/);
  const intel = pickUpdate(releases, { version: "0.1.0", platform: "darwin", arch: "x64" });
  assert.match(intel.downloadUrl, /mac-x64\.zip$/);
});

test("no update when current, and no guessed link when the platform file is not attached yet", () => {
  const releases = [gh("v0.1.1", ["MOTIF-Setup-0.1.1-x64.exe"])];
  assert.equal(pickUpdate(releases, { version: "0.1.1", platform: "win32" }).updateAvailable, false);
  const mac = pickUpdate(releases, { version: "0.1.0", platform: "darwin", arch: "arm64" });
  assert.equal(mac.updateAvailable, true);
  assert.equal(mac.downloadUrl, "");
  assert.equal(mac.hasInstallerForThisPlatform, false);
  assert.equal(pickAssetForPlatform([], { version: "0.1.1", platform: "linux" }), null);
});

test("release gate catches missing, tiny and wrong-version artifacts", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "motif-rel-"));
  const put = (n, size) => fs.writeFileSync(path.join(dir, n), Buffer.alloc(size, 1));
  put("MOTIF-Setup-0.1.1-x64.exe", 2_000_000);
  put("MOTIF-Setup-0.1.0-x64.exe", 2_000_000);
  let r = verifyArtifacts({ version: "0.1.1", releaseDir: dir, platform: "win" });
  assert.equal(r.ok, false);
  assert.ok(r.problems.some((p) => p.startsWith("other version")));
  fs.rmSync(path.join(dir, "MOTIF-Setup-0.1.0-x64.exe"));
  r = verifyArtifacts({ version: "0.1.1", releaseDir: dir, platform: "win" });
  assert.equal(r.ok, true);
  assert.equal(r.files[0].sha256.length, 64);
  r = verifyArtifacts({ version: "0.1.1", releaseDir: dir, platform: "all" });
  assert.equal(r.problems.filter((p) => p.startsWith("missing")).length, 2);
});
