// Turns a plain-language request into a job. Deliberately simple and predictable:
// it reads numbers and keywords, and says what it understood and what it ignored.
import { ASPECTS, loadStyles, normalizeJob } from "./contract.mjs";

const num = "(\\d+(?:[.,]\\d+)?)";
const toSec = (s) => Number(String(s).replace(",", "."));
const clock = (s) => {
  const p = String(s).split(":").map(Number);
  return p.length === 3 ? p[0] * 3600 + p[1] * 60 + p[2] : p.length === 2 ? p[0] * 60 + p[1] : p[0];
};

export function planFromRequest(request, { input, brand = null, style, output = "" } = {}) {
  const text = String(request || "");
  const lower = text.toLowerCase();
  const steps = [];
  const understood = [];
  const notes = [];

  const range = lower.match(/(?:trim|cut|keep)[^\d]*(\d+(?::\d+){0,2}(?:\.\d+)?)\s*(?:s|sec|seconds)?\s*(?:to|-|until|and)\s*(\d+(?::\d+){0,2}(?:\.\d+)?)/);
  const first = lower.match(new RegExp(`first\\s+${num}\\s*(?:s|sec|seconds)\\b`));
  if (range) {
    steps.push({ workflow: "trim", start: clock(range[1]), end: clock(range[2]) });
    understood.push(`trim ${range[1]} to ${range[2]}`);
  } else if (first) {
    steps.push({ workflow: "trim", start: 0, end: toSec(first[1]) });
    understood.push(`keep the first ${first[1]} seconds`);
  }

  const speed = lower.match(new RegExp(`(?:speed(?:\\s*up)?|slow(?:\\s*down)?)[^\\d]*${num}\\s*x`));
  if (speed) {
    const f = toSec(speed[1]);
    steps.push({ workflow: "speed", factor: /slow/.test(speed[0]) && f > 1 ? 1 / f : f });
    understood.push(`speed ${speed[1]}x`);
  }

  let aspect = null;
  for (const a of Object.keys(ASPECTS)) if (lower.includes(a)) aspect = a;
  if (!aspect && /\b(vertical|reels?|shorts?|tiktok|story|stories)\b/.test(lower)) aspect = "9:16";
  if (!aspect && /\b(square)\b/.test(lower)) aspect = "1:1";
  if (!aspect && /\b(landscape|widescreen|youtube)\b/.test(lower)) aspect = "16:9";
  if (aspect) {
    steps.push({ workflow: "reframe", aspect, fit: /\b(pad|letterbox|bars)\b/.test(lower) ? "pad" : "crop" });
    understood.push(`reframe to ${aspect}`);
  }

  const quoted = [...text.matchAll(/["“”']([^"“”']{1,160})["“”']/g)].map((m) => m[1]);
  const wantsTitle = /\b(title|intro|heading)\b/.test(lower);
  const wantsLower = /\b(lower[- ]third|name tag|label)\b/.test(lower);
  const wantsCta = /\b(cta|call to action|outro)\b/.test(lower);
  if (quoted.length && (wantsTitle || wantsLower || wantsCta || /\btext|caption|overlay\b/.test(lower))) {
    const role = wantsLower ? "lower-third" : wantsCta ? "cta" : "title";
    steps.push({ workflow: "text", text: quoted[0], role, at: role === "cta" ? undefined : 0.3, duration: 3 });
    understood.push(`${role} text "${quoted[0]}"`);
  } else if ((wantsTitle || wantsLower || wantsCta) && brand?.name) {
    steps.push({ workflow: "text", text: brand.name, role: wantsLower ? "lower-third" : "title", at: 0.3, duration: 3 });
    understood.push(`${wantsLower ? "lower-third" : "title"} with the brand name`);
    notes.push("No text was given in quotes, so the brand name is used.");
  }

  if (/\b(loud|volume|audio level|normali[sz]e|even out)\b/.test(lower)) {
    steps.push({ workflow: "loudness" });
    understood.push("even out loudness");
  }
  if (/\bfade\b/.test(lower)) {
    steps.push({ workflow: "fade" });
    understood.push("fade in and out");
  }

  const styles = loadStyles();
  let styleId = style;
  if (!styleId) styleId = Object.keys(styles).find((id) => lower.includes(id.replace("-", " ")) || lower.includes(id)) || "clean";

  if (!steps.length) notes.push("Nothing in the request matched a workflow. Say what to do, for example: trim 5 to 20, make it vertical, add a title \"Launch day\", even out the sound.");
  const job = { version: 1, input, output, steps, style: styleId, brand };
  return { job, understood, notes, ok: steps.length > 0 && Boolean(input), normalized: steps.length && input ? normalizeJob(job, { styles }) : null };
}
