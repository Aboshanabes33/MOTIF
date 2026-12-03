import test from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import { verifyWebhook, planFromWhop, patchForWhopEvent, cancelFlagFromEvent, isStale, eventTimeMs, hasProAccess } from "../convex/whopEvents.ts";

const SECRET_RAW = "test-secret";
function sign(secret, id, ts, body) {
  return "v1," + crypto.createHmac("sha256", Buffer.from(secret)).update(`${id}.${ts}.${body}`).digest("base64");
}
const now = 1_800_000_000_000;
const ts = String(now / 1000);

test("signature: valid passes, tampered body, wrong secret, stale timestamp and missing headers fail", async () => {
  const body = '{"type":"payment.succeeded"}';
  const header = sign(SECRET_RAW, "msg_1", ts, body);
  assert.equal(await verifyWebhook(SECRET_RAW, "msg_1", ts, body, header, now), true);
  assert.equal(await verifyWebhook(SECRET_RAW, "msg_1", ts, body + " ", header, now), false);
  assert.equal(await verifyWebhook("other", "msg_1", ts, body, header, now), false);
  assert.equal(await verifyWebhook(SECRET_RAW, "msg_1", String(now / 1000 - 600), body, sign(SECRET_RAW, "msg_1", String(now / 1000 - 600), body), now), false);
  assert.equal(await verifyWebhook(SECRET_RAW, "", ts, body, header, now), false);
  assert.equal(await verifyWebhook("", "msg_1", ts, body, header, now), false);
});

test("whsec_ base64 secrets verify too", async () => {
  const raw = Buffer.from("super-secret-bytes");
  const secret = "whsec_" + raw.toString("base64");
  const body = "{}";
  const header = "v1," + crypto.createHmac("sha256", raw).update(`m.${ts}.${body}`).digest("base64");
  assert.equal(await verifyWebhook(secret, "m", ts, body, header, now), true);
});

test("only configured plan ids map to a plan; unknown ids are ignored", () => {
  const env = { monthly: "plan_m", yearly: "plan_y" };
  assert.equal(planFromWhop({ plan: { id: "plan_y" } }, env), "yearly");
  assert.equal(planFromWhop({ plan_id: "plan_m" }, env), "monthly");
  assert.equal(planFromWhop({ plan: { id: "plan_other" } }, env), null);
  assert.equal(planFromWhop({ plan: { id: "plan_m" } }, {}), null);
});

test("lifecycle: activation, failure, refund, expiry and cancel", () => {
  assert.deepEqual(patchForWhopEvent("membership.activated", "monthly"), { plan: "monthly", planStatus: "active" });
  assert.deepEqual(patchForWhopEvent("payment.succeeded", "yearly"), { plan: "yearly", planStatus: "active" });
  assert.equal(patchForWhopEvent("payment.failed", "monthly").planStatus, "past_due");
  assert.equal(patchForWhopEvent("refund.created", "monthly").planStatus, "inactive");
  assert.equal(patchForWhopEvent("membership.deactivated", "monthly").plan, "free");
  assert.equal(patchForWhopEvent("membership.cancel_at_period_end_changed", "monthly"), null);
  assert.equal(cancelFlagFromEvent("membership.cancel_at_period_end_changed", { cancel_at_period_end: true }), true);
  assert.equal(cancelFlagFromEvent("payment.succeeded", { cancel_at_period_end: true }), null);
});

test("out-of-order and duplicate delivery: older events never overwrite newer state", () => {
  assert.equal(isStale(2000, 1000), true);
  assert.equal(isStale(2000, 2000), false);
  assert.equal(isStale(undefined, 1), false);
  // simulate: deactivated (t=2000) arrives, then a late activated (t=1000) must be dropped
  let state = { planStatus: "active", last: 1500 };
  for (const [type, at] of [["membership.deactivated", 2000], ["membership.activated", 1000], ["membership.deactivated", 2000]]) {
    if (isStale(state.last, at)) continue;
    const p = patchForWhopEvent(type, "monthly");
    state = { planStatus: p.planStatus, last: at };
  }
  assert.equal(state.planStatus, "inactive");
});

test("event time prefers the event's own timestamp", () => {
  assert.equal(eventTimeMs({ timestamp: "2026-12-03T00:00:00Z" }, "1"), Date.parse("2026-12-03T00:00:00Z"));
  assert.equal(eventTimeMs({}, "100"), 100000);
});

test("Pro access needs a server-verified active paid plan", () => {
  assert.equal(hasProAccess({ plan: "monthly", planStatus: "active" }), true);
  for (const bad of [{ plan: "monthly", planStatus: "coming_soon" }, { plan: "monthly", planStatus: "past_due" }, { plan: "free", planStatus: "active" }, null]) assert.equal(hasProAccess(bad), false);
});
