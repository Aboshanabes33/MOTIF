// Builds one ffmpeg command from a job, runs it, and checks the result with ffprobe.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";
import { ASPECTS, normalizeJob } from "./contract.mjs";
import { brandPalette, readableText } from "./brand.mjs";

const FONT_DIRS = {
  linux: ["/usr/share/fonts", "/usr/local/share/fonts"],
  darwin: ["/System/Library/Fonts", "/System/Library/Fonts/Supplemental", "/Library/Fonts"],
  win32: [path.join(process.env.WINDIR || "C:\\Windows", "Fonts")],
};
const FALLBACK_FONTS = {
  linux: ["dejavu/DejaVuSans-Bold.ttf", "liberation/LiberationSans-Bold.ttf", "truetype/dejavu/DejaVuSans-Bold.ttf", "truetype/liberation/LiberationSans-Bold.ttf"],
  darwin: ["Supplemental/Arial Bold.ttf", "Helvetica.ttc", "Arial Bold.ttf"],
  win32: ["arialbd.ttf", "segoeuib.ttf", "tahomabd.ttf"],
};

function findFile(dirs, test, depth = 4) {
  for (const dir of dirs) {
    const walk = (d, left) => {
      let entries = [];
      try { entries = fs.readdirSync(d, { withFileTypes: true }); } catch { return null; }
      for (const e of entries) {
        const p = path.join(d, e.name);
        if (e.isFile() && test(e.name, p)) return p;
      }
      if (left > 0) for (const e of entries) if (e.isDirectory()) { const r = walk(path.join(d, e.name), left - 1); if (r) return r; }
      return null;
    };
    const r = walk(dir, depth);
    if (r) return r;
  }
  return null;
}

/** Brand font if installed (by file name), else a common bold sans, else null (ffmpeg then uses fontconfig). */
export function pickFont(fontName = "", platform = process.platform) {
  const dirs = FONT_DIRS[platform] || [];
  if (fontName) {
    const key = fontName.toLowerCase().replace(/[^a-z0-9]/g, "");
    const hit = findFile(dirs, (n) => /\.(ttf|otf)$/i.test(n) && n.toLowerCase().replace(/[^a-z0-9]/g, "").startsWith(key));
    if (hit) return { file: hit, source: "brand" };
  }
  for (const rel of FALLBACK_FONTS[platform] || []) {
    for (const d of dirs) { const p = path.join(d, rel); if (fs.existsSync(p)) return { file: p, source: "fallback" }; }
  }
  const any = findFile(dirs, (n) => /bold.*\.ttf$/i.test(n) || /^arial.*\.ttf$/i.test(n));
  return any ? { file: any, source: "fallback" } : null;
}

const run = (bin, args, { cwd, timeoutMs = 900_000, onLine, env } = {}) =>
  new Promise((resolve, reject) => {
    const child = spawn(bin, args, { cwd, env: env || process.env, stdio: ["ignore", "pipe", "pipe"] });
    let out = "", err = "";
    const timer = setTimeout(() => { try { child.kill(); } catch { /* ignore */ } reject(new Error("ffmpeg timed out")); }, timeoutMs);
    child.stdout.on("data", (c) => { out += c; });
    child.stderr.on("data", (c) => { err = (err + c).slice(-8000); onLine?.(String(c)); });
    child.on("error", (e) => { clearTimeout(timer); reject(e); });
    child.on("close", (code) => { clearTimeout(timer); code === 0 ? resolve({ out, err }) : reject(Object.assign(new Error(`${path.basename(bin)} exited with ${code}: ${err.split("\n").filter(Boolean).slice(-3).join(" | ")}`), { code })); });
  });

export async function probe(ffprobe, file, env) {
  const { out } = await run(ffprobe, ["-v", "error", "-print_format", "json", "-show_format", "-show_streams", file], { timeoutMs: 60_000, env });
  const j = JSON.parse(out);
  const v = (j.streams || []).find((s) => s.codec_type === "video");
  const a = (j.streams || []).find((s) => s.codec_type === "audio");
  return {
    duration: Number(j.format?.duration) || Number(v?.duration) || 0,
    width: v?.width || 0,
    height: v?.height || 0,
    hasVideo: Boolean(v),
    hasAudio: Boolean(a),
  };
}

const esc = (s) => String(s).replace(/\\/g, "/").replace(/:/g, "\\:").replace(/'/g, "\\'");
const f3 = (n) => Number(n).toFixed(3);

/** Pure: job + source facts -> { filter, outDuration, outWidth, outHeight, textFiles, warnings }. */
export function buildFilters(job, src, { font = null } = {}) {
  const palette = brandPalette(job.brand);
  const sp = job.style.params;
  let w = src.width, h = src.height, dur = src.duration;
  const v = [], a = [];
  const textFiles = [];
  const warnings = [];
  let audio = src.hasAudio;
  for (const step of job.steps) {
    switch (step.workflow) {
      case "trim": {
        const end = step.end == null ? dur : Math.min(step.end, dur);
        if (step.start >= dur) throw new Error(`Trim start (${step.start}s) is after the end of the video (${f3(dur)}s)`);
        v.push(`trim=start=${f3(step.start)}:end=${f3(end)}`, "setpts=PTS-STARTPTS");
        if (audio) a.push(`atrim=start=${f3(step.start)}:end=${f3(end)}`, "asetpts=PTS-STARTPTS");
        dur = end - step.start;
        break;
      }
      case "speed": {
        v.push(`setpts=PTS/${step.factor}`);
        if (audio) a.push(`atempo=${step.factor}`);
        dur /= step.factor;
        break;
      }
      case "reframe": {
        const [tw, th] = ASPECTS[step.aspect];
        if (step.fit === "pad") v.push(`scale=${tw}:${th}:force_original_aspect_ratio=decrease`, `pad=${tw}:${th}:(ow-iw)/2:(oh-ih)/2:color=black`, "setsar=1");
        else v.push(`scale=${tw}:${th}:force_original_aspect_ratio=increase`, `crop=${tw}:${th}`, "setsar=1");
        w = tw; h = th;
        break;
      }
      case "text": {
        const size = Math.max(12, Math.round((h * sp.fontSize) / 100));
        const margin = Math.round((h * sp.margin) / 100);
        let y = { top: `${margin}`, center: "(h-text_h)/2", bottom: `h-text_h-${margin}` }[sp.position];
        if (step.role === "lower-third") y = `h-text_h-${Math.round(h * 0.14)}`;
        const body = sp.uppercase ? step.text.toUpperCase() : step.text;
        const file = `text-${textFiles.length}.txt`;
        textFiles.push({ file, body });
        const at = step.role === "cta" && step.at == null ? Math.max(0, dur - step.duration - 0.3) : step.at;
        const end = Math.min(dur, at + step.duration);
        const d = end - at;
        const fade = Math.min(sp.fadeSeconds, d / 2);
        const alpha = fade > 0
          ? `if(lt(t,${f3(at)}),0,if(lt(t,${f3(at + fade)}),(t-${f3(at)})/${f3(fade)},if(lt(t,${f3(end - fade)}),1,if(lt(t,${f3(end)}),(${f3(end)}-t)/${f3(fade)},0))))`
          : "1";
        const color = readableText(sp.textColorRole, palette, sp.boxColorRole, sp.boxOpacity).replace("#", "0x");
        const box = (palette[sp.boxColorRole] || palette.dark).replace("#", "0x");
        const parts = [
          `textfile=${esc(file)}`,
          font ? `fontfile='${esc(font.file)}'` : null,
          `fontsize=${size}`,
          `fontcolor=${color}`,
          `x=(w-text_w)/2`,
          `y=${y}`,
          `alpha='${alpha}'`,
          `enable='between(t,${f3(at)},${f3(end)})'`,
          sp.boxOpacity > 0 ? `box=1:boxcolor=${box}@${sp.boxOpacity}:boxborderw=${Math.round(size * 0.45)}` : null,
        ].filter(Boolean);
        v.push(`drawtext=${parts.join(":")}`);
        break;
      }
      case "loudness":
        if (audio) a.push(`loudnorm=I=${step.target}:TP=-1.5:LRA=11`);
        else warnings.push("Loudness skipped: the video has no audio.");
        break;
      case "fade": {
        const fi = Math.min(step.inSeconds, dur / 2), fo = Math.min(step.outSeconds, dur / 2);
        if (fi > 0) { v.push(`fade=t=in:st=0:d=${f3(fi)}`); if (audio) a.push(`afade=t=in:st=0:d=${f3(fi)}`); }
        if (fo > 0) { v.push(`fade=t=out:st=${f3(dur - fo)}:d=${f3(fo)}`); if (audio) a.push(`afade=t=out:st=${f3(dur - fo)}:d=${f3(fo)}`); }
        break;
      }
    }
  }
  if (job.steps.some((s) => s.workflow === "text") && !font) warnings.push("No font file was found; ffmpeg will use its default font.");
  const parts = [`[0:v]${v.length ? v.join(",") : "null"},format=yuv420p[v]`];
  if (audio) parts.push(`[0:a]${a.length ? a.join(",") : "anull"}[a]`);
  return { filter: parts.join(";"), outDuration: dur, outWidth: w, outHeight: h, hasAudio: audio, textFiles, warnings };
}

export function defaultOutputDir(env = process.env, platform = process.platform, home = os.homedir()) {
  if (env.MOTIF_VIDEO_OUT) return env.MOTIF_VIDEO_OUT;
  return path.join(home, "Documents", "MOTIF", "video");
}

function uniqueName(dir, base) {
  let name = `${base}.mp4`, i = 2;
  while (fs.existsSync(path.join(dir, name))) name = `${base}-${i++}.mp4`;
  return name;
}

/** Output sanity checks against what the plan said should happen. */
export function validateOutput(info, expected, srcInfo) {
  const checks = [];
  const add = (id, ok, detail) => checks.push({ id, ok, detail });
  add("has-video", info.hasVideo, info.hasVideo ? "video stream present" : "no video stream");
  add("size", info.width === expected.outWidth && info.height === expected.outHeight, `${info.width}x${info.height}, expected ${expected.outWidth}x${expected.outHeight}`);
  const tol = Math.max(0.6, expected.outDuration * 0.04);
  add("duration", Math.abs(info.duration - expected.outDuration) <= tol, `${info.duration.toFixed(2)}s, expected about ${expected.outDuration.toFixed(2)}s`);
  if (srcInfo.hasAudio) add("audio", info.hasAudio, info.hasAudio ? "audio present" : "audio was lost");
  return { ok: checks.every((c) => c.ok), checks };
}

/**
 * Execute a job. `tools` = { ffmpeg, ffprobe, env } from the Dependency Manager.
 * Returns { ok, output, checks, warnings, command } or throws with a plain message.
 */
export async function executeJob(rawJob, { tools, outDir = defaultOutputDir(), onProgress, timeoutMs } = {}) {
  const job = normalizeJob(rawJob);
  if (!fs.existsSync(job.input) || !fs.statSync(job.input).isFile()) throw new Error(`Input file not found: ${job.input}`);
  fs.mkdirSync(outDir, { recursive: true });
  onProgress?.({ step: "probe" });
  const src = await probe(tools.ffprobe, job.input, tools.env);
  if (!src.hasVideo) throw new Error("The input has no video stream");
  const font = job.steps.some((s) => s.workflow === "text") ? pickFont(job.brand?.font) : null;
  const built = buildFilters(job, src, { font });
  const base = (job.output || `${path.basename(job.input, path.extname(job.input))}-motif`).replace(/\.mp4$/i, "").replace(/[^\w .()-]/g, "_");
  const outName = uniqueName(outDir, base);
  const outPath = path.join(outDir, outName);
  const work = fs.mkdtempSync(path.join(os.tmpdir(), "motif-video-"));
  try {
    for (const t of built.textFiles) fs.writeFileSync(path.join(work, t.file), t.body, "utf8");
    const args = ["-y", "-hide_banner", "-i", job.input, "-filter_complex", built.filter, "-map", "[v]"];
    if (built.hasAudio) args.push("-map", "[a]");
    args.push("-c:v", "libx264", "-preset", "veryfast", "-crf", "20", "-pix_fmt", "yuv420p");
    if (built.hasAudio) args.push("-c:a", "aac", "-b:a", "160k");
    args.push("-movflags", "+faststart", outPath);
    onProgress?.({ step: "render" });
    await run(tools.ffmpeg, args, { cwd: work, timeoutMs, env: tools.env });
    onProgress?.({ step: "validate" });
    const info = await probe(tools.ffprobe, outPath, tools.env);
    const verdict = validateOutput(info, built, src);
    return { ok: verdict.ok, output: outPath, checks: verdict.checks, warnings: built.warnings, duration: info.duration, width: info.width, height: info.height };
  } catch (err) {
    try { fs.rmSync(outPath, { force: true }); } catch { /* ignore */ }
    throw err;
  } finally {
    fs.rmSync(work, { recursive: true, force: true });
  }
}
