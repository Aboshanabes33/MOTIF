// Pure rules for the first-run flow. No React, no network: easy to test.
// Answers from the goals, role, country and source screens stay on this computer (prefs.json). They are never sent to telemetry.
import type { Brand, MotionStyle } from "../types";

export type Phase = "pre" | "post";
export const PRE_STEPS = ["welcome", "goals", "role", "country", "brand", "motion", "source", "ready", "saved"] as const;
export const POST_STEPS = ["assistant"] as const;
export type PreStep = (typeof PRE_STEPS)[number];

export const GOALS = ["shorts", "long", "captions", "brand", "agent"] as const;
export const ROLES = ["creator", "marketer", "founder", "agency", "student", "other"] as const;
export const SOURCES = ["x", "instagram", "tiktok", "youtube", "friend", "search", "other"] as const;

export const COLOR_PRESETS: string[][] = [
  ["#ffe600", "#171717", "#f5f5f5", "#8a8a8a"],
  ["#2f7268", "#9fd8cd", "#f2b880", "#0c2729"],
  ["#e63946", "#1d3557", "#a8dadc", "#f1faee"],
  ["#7c6cf0", "#2b2d42", "#ffd166", "#ef476f"],
];

export interface Draft {
  name: string;
  tagline: string;
  colors: string[];
  motionStyle: MotionStyle | "";
  website: string;
}

export interface Answers {
  goals?: string[];
  role?: string;
  country?: string;
  source?: string;
  draft?: Draft;
  brandId?: string;
}

export interface FlowPrefs {
  onboardingCompleted?: boolean;
  onboardingPhase?: Phase | "auth";
  onboardingStep?: number;
  onboardingAnswers?: unknown;
  brands?: unknown[];
}

/**
 * Which part of the flow to show. New users start at "pre". Anyone who already has a Brand,
 * or who had started the old one-modal flow, skips the new screens and only sees the final connect step.
 */
export function resolveFlow(prefs: FlowPrefs | null | undefined): { show: boolean; phase: Phase; step: number } {
  if (!prefs || prefs.onboardingCompleted === true) return { show: false, phase: "post", step: 0 };
  const hasBrand = Array.isArray(prefs.brands) && prefs.brands.length > 0;
  const savedStep = typeof prefs.onboardingStep === "number" && Number.isFinite(prefs.onboardingStep) ? Math.max(0, Math.floor(prefs.onboardingStep)) : 0;
  if (prefs.onboardingPhase === "pre" || prefs.onboardingPhase === "post") {
    const max = (prefs.onboardingPhase === "pre" ? PRE_STEPS.length : POST_STEPS.length) - 1;
    return { show: true, phase: prefs.onboardingPhase, step: Math.min(savedStep, max) };
  }
  if (hasBrand || savedStep > 0) return { show: true, phase: "post", step: 0 };
  return { show: true, phase: "pre", step: 0 };
}

export function cleanAnswers(raw: unknown): Answers {
  if (!raw || typeof raw !== "object") return {};
  const a = raw as Record<string, unknown>;
  const text = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/[\u0000-\u001f<>]/g, " ").trim().slice(0, max) : "");
  const out: Answers = {};
  if (Array.isArray(a.goals)) out.goals = a.goals.filter((g): g is string => typeof g === "string" && (GOALS as readonly string[]).includes(g));
  const pick = (v: unknown, list: readonly string[]) => (typeof v === "string" && list.includes(v) ? v : undefined);
  const role = pick(a.role, ROLES); if (role) out.role = role;
  const source = pick(a.source, SOURCES); if (source) out.source = source;
  const country = typeof a.country === "string" && /^[A-Z]{2}$/.test(a.country) ? a.country : undefined; if (country) out.country = country;
  if (typeof a.brandId === "string" && a.brandId) out.brandId = text(a.brandId, 64);
  if (a.draft && typeof a.draft === "object") {
    const d = a.draft as Record<string, unknown>;
    out.draft = {
      name: text(d.name, 120),
      tagline: text(d.tagline, 160),
      colors: Array.isArray(d.colors) ? d.colors.map((c) => normalizeHex(c)).filter(Boolean).slice(0, 4) : [],
      motionStyle: ["calm", "fast", "cinematic", "playful"].includes(d.motionStyle as string) ? (d.motionStyle as MotionStyle) : "",
      website: text(d.website, 300),
    };
  }
  return out;
}

export function normalizeHex(value: unknown): string {
  const m = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(String(value ?? "").trim());
  if (!m) return "";
  const h = m[1].length === 3 ? m[1].split("").map((c) => c + c).join("") : m[1];
  return `#${h.toLowerCase()}`;
}

/** Only a name is required. Every other screen can be skipped. */
export function canContinue(step: PreStep, answers: Answers): boolean {
  if (step === "brand") return Boolean(answers.draft?.name?.trim());
  return true;
}

/** Fields the Brand will be created with. Optional parts left empty stay empty. */
export function brandPayload(draft: Draft, logo: string): Partial<Brand> {
  const colors = draft.colors.map(normalizeHex).filter(Boolean).slice(0, 4);
  return {
    name: draft.name.trim().slice(0, 120),
    tagline: draft.tagline.trim().slice(0, 160),
    ...(colors.length ? { colors } : {}),
    ...(logo ? { logo } : {}),
    motionStyle: draft.motionStyle,
  };
}

/** Merge website suggestions into the draft without overwriting anything the user already typed. */
export function mergeSuggestion(draft: Draft, s: { name?: string; tagline?: string; colors?: string[] }, defaults: string[]): Draft {
  const untouchedColors = draft.colors.length === 0 || draft.colors.join() === defaults.join();
  return {
    ...draft,
    name: draft.name.trim() ? draft.name : (s.name || "").slice(0, 120),
    tagline: draft.tagline.trim() ? draft.tagline : (s.tagline || "").slice(0, 160),
    colors: untouchedColors && s.colors?.length ? s.colors.map(normalizeHex).filter(Boolean).slice(0, 4) : draft.colors,
  };
}
