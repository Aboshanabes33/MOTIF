import test from "node:test";
import assert from "node:assert/strict";
import { FEATURES, LIMITS, can, entitlementsFor, tierOf, upgradePromptFor } from "../convex/entitlements.ts";

const pro = { plan: "monthly", planStatus: "active" };

test("BYOAI connection and core editing are available on Free and Pro", () => {
  for (const u of [null, { plan: "free", planStatus: "active" }, pro]) {
    assert.equal(can(u, "connect_ai_provider"), true);
    assert.equal(can(u, "core_editing"), true);
  }
});

test("Pro features need a server-verified active paid plan", () => {
  assert.equal(can(pro, "multiple_brands"), true);
  for (const u of [null, { plan: "monthly", planStatus: "coming_soon" }, { plan: "monthly", planStatus: "past_due" }, { plan: "free", planStatus: "active" }]) {
    assert.equal(tierOf(u), "free");
    assert.equal(can(u, "multiple_brands"), false);
  }
});

test("every gated feature has a rationale and a concrete upgrade outcome", () => {
  for (const [key, rule] of Object.entries(FEATURES)) {
    assert.ok(rule.rationale.length > 10, key);
    if (rule.tier === "pro") assert.ok(rule.outcome && rule.outcome.length > 10, key);
  }
});

test("limits: free is one brand and one video, pro is unlimited; prompts only for gated features", () => {
  assert.deepEqual(LIMITS.free, { brands: 1, videos: 1 });
  assert.deepEqual(entitlementsFor(pro).limits, { brands: null, videos: null });
  assert.equal(upgradePromptFor(pro, "automation"), null);
  assert.match(upgradePromptFor(null, "automation").outcome, /batch/);
  assert.equal(upgradePromptFor(null, "connect_ai_provider"), null);
});
