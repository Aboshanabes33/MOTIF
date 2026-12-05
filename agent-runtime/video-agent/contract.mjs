// MOTIF video agent: the contract.
// A job is plain JSON. The planner turns a request into a job, the runner executes it.
//
//   job = {
//     version: 1,
//     input:   "/path/to/source.mp4",
//     output:  "name-of-result"            // file name only, written inside the MOTIF video folder
//     steps:   [ { workflow, ...params } ]  // applied in order
//     style:   "clean" | "bold" | "brand-bar",
//     styleParams: { fontSize: 6, ... },    // optional, validated against styles.json
//     brand:   { name, colors: ["#hex", ...], font?: "Family" }   // optional
//   }
//
// Workflows (each one maps to ffmpeg filters, nothing else runs):
//   trim        { start, end }              seconds; end optional
//   reframe     { aspect: "9:16"|"16:9"|"1:1", fit: "crop"|"pad" }
//   text        { text, at?: seconds, duration?: seconds, role?: "title"|"lower-third"|"cta" }
//   loudness    { target?: -16 }            one-pass loudness normalization
//   fade        { inSeconds?, outSeconds? } picture and sound fade at the ends
//   speed       { factor }                  0.5 to 2
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const CONTRACT_VERSION = 1;
export const HERE = path.dirname(fileURLToPath(import.meta.url));

export const WORKFLOWS = Object.freeze({
  trim: { label: "Trim", params: ["start", "end"] },
  reframe: { label: "Reframe to an aspect ratio", params: ["aspect", "fit"] },
  text: { label: "Text overlay", params: ["text", "at", "duration", "role"] },
  loudness: { label: "Even out loudness", params: ["target"] },
  fade: { label: "Fade in and out", params: ["inSeconds", "outSeconds"] },
  speed: { label: "Change speed", params: ["factor"] },
});

export const ASPECTS = Object.freeze({ "9:16": [1080, 1920], "16:9": [1920, 1080], "1:1": [1080, 1080] });

export class ContractError extends Error {
  constructor(message, field) {
    super(message);
    this.name = "ContractError";
    this.field = field;
  }
}

export function loadStyles(file = path.join(HERE, "styles.json")) {
  return JSON.parse(fs.readFileSync(file, "utf8")).styles;
}

const num = (v, name, min, max) => {
  const n = Number(v);
  if (!Number.isFinite(n) || n < min || n > max) throw new ContractError(`${name} must be a number from ${min} to ${max}`, name);
  return n;
};

/** Merge style defaults with overrides; reject unknown keys and out-of-range values. */
export function resolveStyle(styleId = "clean", overrides = {}, styles = loadStyles()) {
  const style = styles[styleId];
  if (!style) throw new ContractError(`Unknown style "${styleId}". Available: ${Object.keys(styles).join(", ")}`, "style");
  const out = {};
  for (const [key, spec] of Object.entries(style.params)) out[key] = spec.default;
  for (const [key, value] of Object.entries(overrides || {})) {
    const spec = style.params[key];
    if (!spec) throw new ContractError(`Style "${styleId}" has no parameter "${key}"`, key);
    if (spec.options) {
      if (!spec.options.includes(value)) throw new ContractError(`${key} must be one of: ${spec.options.join(", ")}`, key);
      out[key] = value;
    } else if (typeof spec.default === "boolean") {
      out[key] = Boolean(value);
    } else {
      out[key] = num(value, key, spec.min, spec.max);
    }
  }
  return { id: styleId, params: out };
}

/** Validate and normalize one step. Returns a clean copy. */
export function normalizeStep(step) {
  const wf = step?.workflow;
  if (!WORKFLOWS[wf]) throw new ContractError(`Unknown workflow "${wf}". Available: ${Object.keys(WORKFLOWS).join(", ")}`, "workflow");
  switch (wf) {
    case "trim": {
      const start = step.start == null ? 0 : num(step.start, "start", 0, 86400);
      const end = step.end == null ? null : num(step.end, "end", 0, 86400);
      if (end !== null && end <= start) throw new ContractError("end must be after start", "end");
      return { workflow: wf, start, end };
    }
    case "reframe": {
      const aspect = step.aspect || "9:16";
      if (!ASPECTS[aspect]) throw new ContractError(`aspect must be one of: ${Object.keys(ASPECTS).join(", ")}`, "aspect");
      const fit = step.fit === "pad" ? "pad" : "crop";
      return { workflow: wf, aspect, fit };
    }
    case "text": {
      const text = String(step.text ?? "").trim();
      if (!text) throw new ContractError("text is required", "text");
      if (text.length > 160) throw new ContractError("text is limited to 160 characters", "text");
      const role = ["title", "lower-third", "cta"].includes(step.role) ? step.role : "title";
      return {
        workflow: wf, text, role,
        at: step.at == null ? 0 : num(step.at, "at", 0, 86400),
        duration: step.duration == null ? 3 : num(step.duration, "duration", 0.2, 600),
      };
    }
    case "loudness":
      return { workflow: wf, target: step.target == null ? -16 : num(step.target, "target", -30, -5) };
    case "fade":
      return {
        workflow: wf,
        inSeconds: step.inSeconds == null ? 0.5 : num(step.inSeconds, "inSeconds", 0, 10),
        outSeconds: step.outSeconds == null ? 0.5 : num(step.outSeconds, "outSeconds", 0, 10),
      };
    case "speed":
      return { workflow: wf, factor: num(step.factor, "factor", 0.5, 2) };
    default:
      throw new ContractError("unreachable", "workflow");
  }
}

export function normalizeJob(job, { styles = loadStyles() } = {}) {
  if (!job || typeof job !== "object") throw new ContractError("job must be an object", "job");
  if (!job.input || typeof job.input !== "string") throw new ContractError("input file path is required", "input");
  const steps = (job.steps || []).map(normalizeStep);
  if (!steps.length) throw new ContractError("at least one step is required", "steps");
  const style = resolveStyle(job.style || "clean", job.styleParams, styles);
  const output = String(job.output || "").trim();
  if (output && (/[\\/]/.test(output) || output.startsWith(".") || output.length > 80)) {
    throw new ContractError("output must be a plain file name", "output");
  }
  return { version: CONTRACT_VERSION, input: job.input, output, steps, style, brand: normalizeBrand(job.brand) };
}

const HEX = /^#?([0-9a-f]{6})$/i;
export function normalizeBrand(brand) {
  if (!brand) return null;
  const colors = (brand.colors || []).map((c) => String(c).trim()).filter((c) => HEX.test(c)).map((c) => `#${c.replace("#", "").toLowerCase()}`);
  const font = typeof brand.font === "string" && /^[\w .-]{1,60}$/.test(brand.font) ? brand.font : "";
  return { name: String(brand.name || "").slice(0, 80), colors, font };
}
