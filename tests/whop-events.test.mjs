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

import { resolveBillingConfig, identityFromWhop, shouldApply, rankOfStatus, applyWhopToStore } from "../convex/whopEvents.ts";

function memStore(users) {
  const events = new Set();
  return {
    users,
    events,
    seen: async (id) => events.has(id),
    byMembership: async (id) => users.find((u) => u.whopMembershipId === id) ?? null,
    byWhopUser: async (id) => users.find((u) => u.whopUserId === id) ?? null,
    byEmail: async (e) => users.find((u) => u.email === e) ?? null,
    allUsers: async () => users,
    patch: async (id, f) => Object.assign(users.find((u) => u._id === id), f),
    record: async (r) => { events.add(r.webhookId); },
  };
}
const act = (over = {}) => ({ webhookId: "w1", type: "payment.succeeded", membershipId: "mem_1", whopUserId: "user_1", email: "a@x.com", plan: "monthly", planStatus: "active", eventAt: 1000, ...over });

test("billing config fails closed: environment must be named and everything present", () => {
  const ok = { WHOP_ENV: "sandbox", WHOP_WEBHOOK_SECRET: "s", WHOP_PLAN_ID_MONTHLY: "plan_m", WHOP_PLAN_ID_YEARLY: "plan_y" };
  assert.equal(resolveBillingConfig(ok).ok, true);
  assert.equal(resolveBillingConfig({ ...ok, WHOP_ENV: "" }).ok, false);
  assert.equal(resolveBillingConfig({ ...ok, WHOP_ENV: "staging" }).ok, false);
  assert.equal(resolveBillingConfig({ ...ok, WHOP_WEBHOOK_SECRET: "" }).ok, false);
  assert.equal(resolveBillingConfig({ ...ok, WHOP_PLAN_ID_YEARLY: "" }).ok, false);
  assert.equal(resolveBillingConfig({ ...ok, WHOP_PLAN_ID_YEARLY: "plan_m" }).ok, false);
  assert.equal(resolveBillingConfig({ ...ok, WHOP_ENV: "Production" }).env, "production");
});

test("identity comes from stable Whop ids; email is only a fallback", () => {
  assert.deepEqual(identityFromWhop({ id: "mem_9", user: { id: "user_9", email: "e@x.com" } }), { membershipId: "mem_9", whopUserId: "user_9", email: "e@x.com" });
  assert.equal(identityFromWhop({ id: "pay_9", membership: { id: "mem_7" } }).membershipId, "mem_7");
  assert.equal(identityFromWhop({ id: "pay_9" }).membershipId, undefined);
});

test("same-instant tie: loss of access beats a grant", () => {
  assert.equal(shouldApply({ at: 5, rank: 3 }, 5, rankOfStatus("active")), false);
  assert.equal(shouldApply({ at: 5, rank: 1 }, 5, rankOfStatus("inactive")), true);
  assert.equal(shouldApply({ at: 5, rank: 1 }, 4, 3), false);
  assert.equal(shouldApply(undefined, 1, 1), true);
});

test("entitlement processing is idempotent: a replayed webhook id changes nothing", async () => {
  const s = memStore([{ _id: "u1", email: "a@x.com", plan: "free", planStatus: "active" }]);
  assert.equal(await applyWhopToStore(s, act()), "applied");
  assert.equal(s.users[0].planStatus, "active");
  s.users[0].planStatus = "inactive"; // pretend a later event changed it
  assert.equal(await applyWhopToStore(s, act()), "duplicate");
  assert.equal(s.users[0].planStatus, "inactive");
});

test("out-of-order: a late activation cannot undo a refund or expiry", async () => {
  const s = memStore([{ _id: "u1", email: "a@x.com" }]);
  await applyWhopToStore(s, act({ webhookId: "a", eventAt: 1000 }));
  await applyWhopToStore(s, act({ webhookId: "r", type: "refund.created", plan: "free", planStatus: "inactive", eventAt: 3000 }));
  assert.equal(await applyWhopToStore(s, act({ webhookId: "late", eventAt: 2000 })), "stale");
  assert.equal(s.users[0].planStatus, "inactive");
  assert.equal(s.users[0].plan, "free");
  // a genuinely newer renewal does restore access
  assert.equal(await applyWhopToStore(s, act({ webhookId: "renew", eventAt: 4000 })), "applied");
  assert.equal(s.users[0].planStatus, "active");
});

test("identity matching: stable ids win over email, and an email never hijacks a bound account", async () => {
  const s = memStore([
    { _id: "u1", email: "a@x.com", whopUserId: "user_1", whopMembershipId: "mem_1" },
    { _id: "u2", email: "b@x.com" },
  ]);
  // email changed on Whop side, ids still match user 1
  assert.equal(await applyWhopToStore(s, act({ email: "new@x.com", planStatus: "past_due", type: "payment.failed", eventAt: 2000 })), "applied");
  assert.equal(s.users[0].planStatus, "past_due");
  // a different Whop user presenting user 1's email is not linked to user 1
  assert.equal(await applyWhopToStore(s, act({ webhookId: "x", membershipId: "mem_2", whopUserId: "user_2", email: "a@x.com", eventAt: 3000 })), "no_user");
  // first event for user 2 links their ids by email
  assert.equal(await applyWhopToStore(s, act({ webhookId: "y", membershipId: "mem_3", whopUserId: "user_3", email: "b@x.com", eventAt: 3000 })), "applied");
  assert.equal(s.users[1].whopUserId, "user_3");
});

test("no matching account is not recorded, so a redelivery works after signup; dispute and cancel policy", async () => {
  const users = [];
  const s = memStore(users);
  assert.equal(await applyWhopToStore(s, act()), "no_user");
  assert.equal(s.events.size, 0);
  users.push({ _id: "u1", email: "a@x.com" });
  assert.equal(await applyWhopToStore(s, act()), "applied");
  const d = patchForWhopEvent("dispute.created", "yearly");
  assert.equal(d.planStatus, "inactive");
  assert.equal(d.plan, "free");
  // cancel at period end keeps access
  assert.equal(await applyWhopToStore(s, { webhookId: "c", type: "membership.cancel_at_period_end_changed", membershipId: "mem_1", cancelAtPeriodEnd: true, eventAt: 2000 }), "applied");
  assert.equal(s.users[0].planStatus, "active");
  assert.equal(s.users[0].cancelAtPeriodEnd, true);
});
