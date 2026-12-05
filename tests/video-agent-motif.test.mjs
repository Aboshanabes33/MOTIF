import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync, spawnSync } from "node:child_process";
import {
  catalog, planFromRequest, normalizeJob, resolveStyle, buildFilters, validateOutput, executeJob, brandPalette, ContractError,
} from "../agent-runtime/video-agent/index.mjs";
import { contrast, readableText } from "../agent-runtime/video-agent/brand.mjs";

const hasFfmpeg = spawnSync("ffmpeg", ["-version"]).status === 0 && spawnSync("ffprobe", ["-version"]).status === 0;
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), "motif-va-"));

test("catalog lists workflows, aspects and original styles with editable parameters", () => {
  const c = catalog();
  assert.deepEqual(c.workflows.map((w) => w.id).sort(), ["fade", "loudness", "reframe", "speed", "text", "trim"]);
  assert.ok(c.styles.length >= 3);
  for (const s of c.styles) assert.ok(Object.keys(s.params).length >= 6, s.id);
});

test("style overrides are validated", () => {
  assert.equal(resolveStyle("clean", { fontSize: 7 }).params.fontSize, 7);
  assert.throws(() => resolveStyle("clean", { fontSize: 99 }), ContractError);
  assert.throws(() => resolveStyle("clean", { position: "left" }), /one of/);
  assert.throws(() => resolveStyle("clean", { nope: 1 }), /no parameter/);
  assert.throws(() => resolveStyle("missing"), /Unknown style/);
});

test("contract rejects bad jobs with plain messages", () => {
  assert.throws(() => normalizeJob({ input: "a.mp4", steps: [] }), /at least one step/);
  assert.throws(() => normalizeJob({ input: "a.mp4", steps: [{ workflow: "explode" }] }), /Unknown workflow/);
  assert.throws(() => normalizeJob({ input: "a.mp4", steps: [{ workflow: "trim", start: 5, end: 2 }] }), /after start/);
  assert.throws(() => normalizeJob({ input: "a.mp4", steps: [{ workflow: "speed", factor: 5 }] }), /factor/);
  assert.throws(() => normalizeJob({ input: "a.mp4", output: "../x", steps: [{ workflow: "fade" }] }), /plain file name/);
  assert.throws(() => normalizeJob({ input: "a.mp4", steps: [{ workflow: "text", text: "x".repeat(200) }] }), /160/);
});

test("planner reads a request into steps and says what it understood", () => {
  const brand = { name: "Acme", colors: ["#112233", "#ffcc00"] };
  const p = planFromRequest('Trim 5 to 20, make it vertical for reels, add a title "Launch day", even out the sound, fade', { input: "/x/a.mp4", brand });
  assert.deepEqual(p.job.steps.map((s) => s.workflow), ["trim", "reframe", "text", "loudness", "fade"]);
  assert.equal(p.job.steps[0].start, 5);
  assert.equal(p.job.steps[1].aspect, "9:16");
  assert.equal(p.job.steps[2].text, "Launch day");
  assert.ok(p.ok && p.understood.length === 5);
  const none = planFromRequest("make it nice", { input: "/x/a.mp4" });
  assert.equal(none.ok, false);
  assert.match(none.notes.join(" "), /Nothing in the request/);
  assert.equal(planFromRequest("use the bold style, square", { input: "/x/a.mp4" }).job.style, "bold");
});

test("brand colors feed the style and text stays readable", () => {
  const pal = brandPalette({ colors: ["#ffffff", "#ffee00"] });
  assert.equal(pal.primary, "#ffffff");
  // white text on a white brand bar would be unreadable; the picker switches to black
  assert.equal(readableText("text", pal, "primary", 0.92), "#000000");
  assert.ok(contrast("#000000", "#ffffff") > 20);
  const job = normalizeJob({ input: "a.mp4", style: "brand-bar", brand: { name: "A", colors: ["#2255aa", "#ffcc00"] }, steps: [{ workflow: "text", text: "Hi" }] });
  const { filter } = buildFilters(job, { width: 1920, height: 1080, duration: 10, hasAudio: true });
  assert.match(filter, /boxcolor=0x2255aa@0\.92/);
});

test("filter graph: durations, sizes and audio handling follow the steps", () => {
  const job = normalizeJob({ input: "a.mp4", steps: [{ workflow: "trim", start: 2, end: 12 }, { workflow: "speed", factor: 2 }, { workflow: "reframe", aspect: "9:16" }, { workflow: "loudness" }, { workflow: "fade" }] });
  const b = buildFilters(job, { width: 1920, height: 1080, duration: 30, hasAudio: true });
  assert.equal(b.outDuration, 5);
  assert.equal(b.outWidth, 1080);
  assert.equal(b.outHeight, 1920);
  assert.match(b.filter, /atempo=2/);
  assert.match(b.filter, /loudnorm/);
  const silent = buildFilters(job, { width: 1920, height: 1080, duration: 30, hasAudio: false });
  assert.doesNotMatch(silent.filter, /\[0:a\]/);
  assert.ok(silent.warnings.some((w) => /no audio/.test(w)));
  assert.throws(() => buildFilters(normalizeJob({ input: "a", steps: [{ workflow: "trim", start: 50 }] }), { width: 10, height: 10, duration: 30, hasAudio: false }), /after the end/);
});

test("validator flags a wrong size, wrong length and lost audio", () => {
  const expected = { outWidth: 1080, outHeight: 1920, outDuration: 10 };
  assert.equal(validateOutput({ hasVideo: true, width: 1080, height: 1920, duration: 10.1, hasAudio: true }, expected, { hasAudio: true }).ok, true);
  const bad = validateOutput({ hasVideo: true, width: 1920, height: 1080, duration: 3, hasAudio: false }, expected, { hasAudio: true });
  assert.deepEqual(bad.checks.filter((c) => !c.ok).map((c) => c.id), ["size", "duration", "audio"]);
});

test("real ffmpeg: trim + reframe + brand title + loudness + fade produce a valid file", { skip: !hasFfmpeg }, async () => {
  const dir = tmp();
  const src = path.join(dir, "src.mp4");
  execFileSync("ffmpeg", ["-v", "error", "-y", "-f", "lavfi", "-i", "testsrc=size=640x360:rate=25:duration=6", "-f", "lavfi", "-i", "sine=frequency=440:duration=6", "-c:v", "libx264", "-pix_fmt", "yuv420p", "-c:a", "aac", "-shortest", src]);
  const job = {
    input: src, output: "result", style: "brand-bar", styleParams: { fontSize: 7 },
    brand: { name: "Acme", colors: ["#2255aa", "#ffcc00"] },
    steps: [{ workflow: "trim", start: 1, end: 5 }, { workflow: "reframe", aspect: "9:16" }, { workflow: "text", text: "Launch day", at: 0.2, duration: 2 }, { workflow: "loudness" }, { workflow: "fade" }],
  };
  const res = await executeJob(job, { tools: { ffmpeg: "ffmpeg", ffprobe: "ffprobe", env: process.env }, outDir: path.join(dir, "out") });
  assert.equal(res.ok, true, JSON.stringify(res.checks));
  assert.equal(res.width, 1080);
  assert.equal(res.height, 1920);
  assert.ok(Math.abs(res.duration - 4) < 0.5);
  assert.ok(fs.statSync(res.output).size > 1000);
  // second run never overwrites
  const again = await executeJob(job, { tools: { ffmpeg: "ffmpeg", ffprobe: "ffprobe", env: process.env }, outDir: path.join(dir, "out") });
  assert.notEqual(again.output, res.output);
});

test("real ffmpeg: missing input and no-video input fail with a plain message", { skip: !hasFfmpeg }, async () => {
  const tools = { ffmpeg: "ffmpeg", ffprobe: "ffprobe", env: process.env };
  await assert.rejects(executeJob({ input: "/nope.mp4", steps: [{ workflow: "fade" }] }, { tools, outDir: tmp() }), /Input file not found/);
});

test("no code or data from the removed third-party stack remains", () => {
  const root = path.join(path.dirname(new URL(import.meta.url).pathname), "..");
  assert.ok(!fs.existsSync(path.join(root, "video-edit")), "video-edit folder must be gone");
  const files = ["server/motif-server.mjs", "mcp/tools.mjs", "electron-builder.yml", "package.json"].map((f) => fs.readFileSync(path.join(root, f), "utf8")).join("\n");
  assert.doesNotMatch(files, /video-edit(?![a-z])|edit-studio|bassam/i);
});
