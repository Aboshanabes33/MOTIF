import test from "node:test";
import assert from "node:assert/strict";
import { resolveFlow, cleanAnswers, canContinue, brandPayload, mergeSuggestion, PRE_STEPS, COLOR_PRESETS } from "../src/onboarding/logic.ts";

test("new users start at the first screen; completed users never see the flow", () => {
  assert.deepEqual(resolveFlow({ brands: [] }), { show: true, phase: "pre", step: 0 });
  assert.equal(resolveFlow({ onboardingCompleted: true }).show, false);
  assert.equal(resolveFlow(null).show, false);
});

test("resume: reopening continues at the saved screen of the saved part", () => {
  assert.deepEqual(resolveFlow({ onboardingPhase: "pre", onboardingStep: 5, brands: [] }), { show: true, phase: "pre", step: 5 });
  assert.deepEqual(resolveFlow({ onboardingPhase: "post", onboardingStep: 0, brands: [{}] }), { show: true, phase: "post", step: 0 });
  assert.equal(resolveFlow({ onboardingPhase: "pre", onboardingStep: 99 }).step, PRE_STEPS.length - 1);
  assert.equal(resolveFlow({ onboardingPhase: "pre", onboardingStep: -3 }).step, 0);
});

test("existing users: a Brand or the old modal progress skips the new screens", () => {
  assert.deepEqual(resolveFlow({ brands: [{ name: "Qafila" }] }), { show: true, phase: "post", step: 0 });
  assert.deepEqual(resolveFlow({ onboardingStep: 1, brands: [] }), { show: true, phase: "post", step: 0 });
});

test("skipping optional screens still makes a usable Brand; only the name is required", () => {
  assert.equal(canContinue("brand", {}), false);
  assert.equal(canContinue("brand", { draft: { name: "  ", tagline: "", colors: [], motionStyle: "", website: "" } }), false);
  for (const s of ["welcome", "goals", "role", "country", "motion", "source", "ready", "saved"]) assert.equal(canContinue(s, {}), true, s);
  const p = brandPayload({ name: " Acme ", tagline: "", colors: [], motionStyle: "", website: "" }, "");
  assert.deepEqual(p, { name: "Acme", tagline: "", motionStyle: "" });
});

test("brandPayload keeps at most four valid colors and the chosen motion style", () => {
  const p = brandPayload({ name: "A", tagline: "t", colors: ["#FFF", "nope", "#112233", "#445566", "#778899", "#aabbcc"], motionStyle: "cinematic", website: "" }, "data:image/png;base64,AAAA");
  assert.deepEqual(p.colors, ["#ffffff", "#112233", "#445566", "#778899"]);
  assert.equal(p.motionStyle, "cinematic");
  assert.equal(p.logo, "data:image/png;base64,AAAA");
});

test("saved answers are cleaned: unknown values dropped, text short and plain", () => {
  const a = cleanAnswers({ goals: ["shorts", "evil"], role: "hacker", country: "sa", source: "x", draft: { name: "<b>Hi</b>", colors: ["#ABC", 5], motionStyle: "wild", website: "x".repeat(999) }, extra: 1 });
  assert.deepEqual(a.goals, ["shorts"]);
  assert.equal(a.role, undefined);
  assert.equal(a.country, undefined);
  assert.equal(a.source, "x");
  assert.ok(!/[<>]/.test(a.draft.name));
  assert.deepEqual(a.draft.colors, ["#aabbcc"]);
  assert.equal(a.draft.motionStyle, "");
  assert.equal(a.draft.website.length, 300);
  assert.equal("extra" in a, false);
});

test("website suggestions never overwrite what the user typed", () => {
  const typed = { name: "Mine", tagline: "", colors: ["#111111"], motionStyle: "calm", website: "x.com" };
  const m = mergeSuggestion(typed, { name: "Theirs", tagline: "Their line", colors: ["#e63946"] }, COLOR_PRESETS[0]);
  assert.equal(m.name, "Mine");
  assert.equal(m.tagline, "Their line");
  assert.deepEqual(m.colors, ["#111111"]);
  const fresh = mergeSuggestion({ name: "", tagline: "", colors: COLOR_PRESETS[0], motionStyle: "", website: "" }, { name: "Theirs", colors: ["#e63946"] }, COLOR_PRESETS[0]);
  assert.equal(fresh.name, "Theirs");
  assert.deepEqual(fresh.colors, ["#e63946"]);
});
