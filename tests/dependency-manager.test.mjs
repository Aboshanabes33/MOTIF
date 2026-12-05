import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import crypto from "node:crypto";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { createDependencyManager, loadCatalog, loadCapability } from "../agent-runtime/dependency-manager/index.mjs";
import { parseVersion, satisfies, defaultHome, platformKey } from "../agent-runtime/dependency-manager/util.mjs";
import { resolveArtifact, resolvePlan } from "../agent-runtime/dependency-manager/resolve.mjs";

const posix = process.platform !== "win32";
const HERE = path.dirname(fileURLToPath(import.meta.url));
const tmp = (p) => fs.mkdtempSync(path.join(os.tmpdir(), `motif-dm-${p}-`));

/** A fake ffmpeg/ffprobe pair as shell scripts, packed into a real tar archive with a real checksum. */
function fakeArchive({ version = "7.0.2", encodeFails = false } = {}) {
  const root = tmp("src");
  const dir = path.join(root, "pkg");
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, "ffmpeg"), `#!/bin/sh
if [ "$1" = "-version" ]; then echo "ffmpeg version ${version} Copyright"; exit 0; fi
${encodeFails ? "exit 1" : 'for last; do :; done; echo data > "$last"; exit 0'}
`);
  fs.writeFileSync(path.join(dir, "ffprobe"), `#!/bin/sh
if [ "$1" = "-version" ]; then echo "ffprobe version ${version} Copyright"; exit 0; fi
echo 0.5
`);
  fs.chmodSync(path.join(dir, "ffmpeg"), 0o755);
  fs.chmodSync(path.join(dir, "ffprobe"), 0o755);
  const archive = path.join(root, "fake.tar");
  execFileSync("tar", ["-cf", archive, "-C", root, "pkg"]);
  const sha256 = crypto.createHash("sha256").update(fs.readFileSync(archive)).digest("hex");
  return { archive, sha256, version };
}

function setup({ fake, sha256, platform = "linux", arch = "x64" } = {}) {
  const f = fake || fakeArchive();
  const catalog = {
    schema: 1,
    dependencies: {
      ffmpeg: {
        id: "ffmpeg", label: "FFmpeg", provides: ["ffmpeg", "ffprobe"],
        artifacts: { "linux-x64": { version: f.version, url: "https://example.invalid/fake.tar", sha256: sha256 || f.sha256, size: fs.statSync(f.archive).size, extract: "tar", binaries: { ffmpeg: "pkg/ffmpeg", ffprobe: "pkg/ffprobe" } } },
      },
    },
  };
  const calls = { downloads: [] };
  const download = async (url, dest, { start = 0 } = {}) => {
    calls.downloads.push({ url, start });
    if (calls.interruptAt && start === 0) {
      const buf = fs.readFileSync(f.archive);
      fs.writeFileSync(dest, buf.subarray(0, calls.interruptAt));
      const e = new Error("connection reset"); e.code = "ECONNRESET"; throw e;
    }
    const buf = fs.readFileSync(f.archive);
    if (start > 0) fs.appendFileSync(dest, buf.subarray(start)); else fs.writeFileSync(dest, buf);
  };
  const capability = { id: "video-agent", version: 1, dependencies: [{ id: "ffmpeg", required: true, range: ">=5.0", needs: ["ffmpeg", "ffprobe"] }] };
  const home = tmp("home");
  // detect only sees managed installs: empty PATH hides any real ffmpeg on the machine
  const mgr = createDependencyManager({ home, catalog, download, getCapability: () => capability, platform, arch, env: { PATH: "/nonexistent" }, detectEnv: { PATH: "/nonexistent" } });
  return { mgr, calls, home, fake: f };
}

test("versions parse and ranges match", () => {
  assert.deepEqual(parseVersion("ffmpeg version 7.0.2-static"), [7, 0, 2]);
  assert.equal(parseVersion("n/a"), null);
  assert.equal(satisfies("4.4.2", ">=5.0"), false);
  assert.equal(satisfies("7.1", ">=5.0"), true);
  assert.equal(satisfies("7.1", "7.x"), true);
  assert.equal(satisfies("8.0", "7.x"), false);
  assert.equal(satisfies(null, ">=5.0"), false);
});

test("managed home is user-scoped on every OS", () => {
  assert.match(defaultHome({}, "linux", "/home/u"), /^\/home\/u\/\.local\/share\/motif\/deps$/);
  assert.equal(defaultHome({ XDG_DATA_HOME: "/x" }, "linux", "/home/u"), "/x/motif/deps");
  assert.equal(defaultHome({}, "darwin", "/Users/u"), "/Users/u/Library/Application Support/MOTIF/deps");
  assert.match(defaultHome({ LOCALAPPDATA: "C:\\Users\\u\\AppData\\Local" }, "win32", "C:\\Users\\u"), /MOTIF\\deps$/);
  assert.equal(defaultHome({ MOTIF_DEPS_HOME: "/custom" }), "/custom");
  assert.equal(platformKey("darwin", "arm64"), "darwin-arm64");
});

test("shipped catalog and capability are consistent: pinned, checksummed, every platform resolves", () => {
  const catalog = loadCatalog();
  const cap = loadCapability("video-agent");
  assert.equal(cap.dependencies[0].id, "ffmpeg");
  const dep = catalog.dependencies.ffmpeg;
  for (const key of ["linux-x64", "win32-x64", "darwin-x64", "darwin-arm64"]) {
    const art = resolveArtifact(dep, key);
    assert.ok(art, key);
    for (const part of art.parts || [art]) {
      assert.match(part.url, /^https:\/\//);
      assert.match(part.sha256, /^[0-9a-f]{64}$/);
    }
  }
  assert.equal(resolveArtifact(dep, "freebsd-x64"), null);
  assert.throws(() => loadCapability("../etc/passwd"), /Unknown capability/);
});

test("resolve: ready, install and unsupported", () => {
  const catalog = loadCatalog();
  const cap = loadCapability("video-agent");
  const ok = { ffmpeg: { tools: { ffmpeg: { ok: true, version: [7, 0, 2], versionText: "7.0.2" }, ffprobe: { ok: true, version: [7, 0, 2], versionText: "7.0.2" } } } };
  assert.equal(resolvePlan({ capability: cap, catalog, detected: ok, platformKeyValue: "linux-x64" })[0].status, "ready");
  const old = { ffmpeg: { tools: { ffmpeg: { ok: true, version: [4, 4, 2], versionText: "4.4.2" }, ffprobe: { ok: true, version: [4, 4, 2] } } } };
  assert.equal(resolvePlan({ capability: cap, catalog, detected: old, platformKeyValue: "linux-x64" })[0].status, "install");
  assert.equal(resolvePlan({ capability: cap, catalog, detected: old, platformKeyValue: "freebsd-x64" })[0].status, "unsupported");
});

test("install: detects, downloads, verifies checksum, places binaries, runs a real health check, resumes the task", { skip: !posix }, async () => {
  const { mgr, calls, home } = setup();
  assert.equal((await mgr.status("video-agent")).ready, false);
  const steps = [];
  const res = await mgr.run("video-agent", async ({ env }) => env.PATH.split(":")[0], { onProgress: (s) => steps.push(s.step) });
  assert.equal(res.ok, true);
  assert.equal(res.result, path.join(home, "bin", "ffmpeg"));
  for (const s of ["download", "verify-download", "extract", "place", "verify", "resume"]) assert.ok(steps.includes(s), s);
  assert.equal(calls.downloads.length, 1);
  assert.equal((await mgr.status("video-agent")).ready, true);
  assert.equal(JSON.parse(fs.readFileSync(path.join(home, "state.json"), "utf8")).deps.ffmpeg.status, "ready");
});

test("idempotent: a second ensure downloads nothing", { skip: !posix }, async () => {
  const { mgr, calls } = setup();
  assert.equal((await mgr.ensure("video-agent")).ok, true);
  assert.equal((await mgr.ensure("video-agent")).ok, true);
  assert.equal(calls.downloads.length, 1);
});

test("concurrent ensure calls share one install", { skip: !posix }, async () => {
  const { mgr, calls } = setup();
  const [a, b] = await Promise.all([mgr.ensure("video-agent"), mgr.ensure("video-agent")]);
  assert.equal(a.ok && b.ok, true);
  assert.equal(calls.downloads.length, 1);
});

test("checksum mismatch is rejected, nothing is installed, the message is plain", { skip: !posix }, async () => {
  const { mgr, home } = setup({ sha256: "0".repeat(64) });
  const res = await mgr.ensure("video-agent");
  assert.equal(res.ok, false);
  assert.equal(res.error.code, "CHECKSUM");
  assert.match(res.error.message, /did not match/);
  assert.ok(!fs.existsSync(path.join(home, "bin", "ffmpeg", "ffmpeg")));
  assert.equal((await mgr.status("video-agent")).lastError.code, "CHECKSUM");
});

test("interrupted download resumes from the partial file and finishes", { skip: !posix }, async () => {
  const { mgr, calls } = setup();
  calls.interruptAt = 300;
  const first = await mgr.ensure("video-agent");
  assert.equal(first.ok, false);
  assert.equal(first.error.code, "OFFLINE");
  calls.interruptAt = 0;
  const second = await mgr.ensure("video-agent");
  assert.equal(second.ok, true);
  assert.equal(calls.downloads.length, 2);
  assert.ok(calls.downloads[1].start > 0, "second attempt must resume, not restart");
});

test("a build that fails its test run is not kept and is reported as a verify failure", { skip: !posix }, async () => {
  const { mgr, home } = setup({ fake: fakeArchive({ encodeFails: true }) });
  const res = await mgr.ensure("video-agent");
  assert.equal(res.error.code, "VERIFY");
  assert.ok(!fs.existsSync(path.join(home, "bin", "ffmpeg", "ffmpeg")), "failed build must be removed");
  assert.equal((await mgr.status("video-agent")).ready, false);
});

test("a version below the required range triggers an install, not a silent pass", { skip: !posix }, async () => {
  const { mgr } = setup({ fake: fakeArchive({ version: "4.1.0" }) });
  const res = await mgr.ensure("video-agent");
  assert.equal(res.ok, false);
  assert.equal(res.error.code, "VERIFY");
});

test("unsupported platform gives a clear manual step, no install attempt", async () => {
  const { mgr, calls } = setup({ platform: "freebsd" });
  const res = await mgr.ensure("video-agent");
  assert.equal(res.ok, false);
  assert.equal(res.error.code, "UNSUPPORTED");
  assert.match(res.error.message, /Install FFmpeg yourself/);
  assert.equal(calls.downloads.length, 0);
});

test("unwritable home gives a permission message", { skip: !posix || (process.getuid && process.getuid() === 0) }, async () => {
  const { mgr, home } = setup();
  fs.chmodSync(home, 0o500);
  try {
    const res = await mgr.ensure("video-agent");
    assert.equal(res.ok, false);
    assert.equal(res.error.code, "PERMISSION");
  } finally { fs.chmodSync(home, 0o700); }
});

test("a failing task after setup reports the task stage, not a setup error", { skip: !posix }, async () => {
  const { mgr } = setup();
  const res = await mgr.run("video-agent", async () => { throw new Error("boom"); });
  assert.equal(res.ok, false);
  assert.equal(res.stage, "task");
});

test("the manager never invokes sudo or admin elevation", () => {
  const dir = path.join(HERE, "..", "agent-runtime", "dependency-manager");
  for (const f of fs.readdirSync(dir).filter((n) => n.endsWith(".mjs"))) {
    const src = fs.readFileSync(path.join(dir, f), "utf8");
    assert.doesNotMatch(src, /["'`](sudo|pkexec|runas|doas|gsudo)["'`]/, f);
    assert.doesNotMatch(src, /\b(apt|apt-get|dnf|yum|brew|choco|winget)\b.*(install)/, f);
  }
});
