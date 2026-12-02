import test from "node:test";
import assert from "node:assert/strict";
import { alertForPlanChoice, alertForSignup, alertForWhopEvent } from "../convex/notifyFormat.ts";

test("payment event becomes an alert with who, amount and plan", () => {
  const a = alertForWhopEvent("payment.succeeded", {
    user: { email: "a@b.co" },
    total: 50.99,
    currency: "sar",
    plan: { title: "MOTIF Monthly" },
  });
  assert.equal(a.title, "MOTIF: Payment received");
  assert.equal(a.content, "a@b.co | 50.99 SAR | MOTIF Monthly");
});

test("cancel, refund and dispute events are reported", () => {
  assert.equal(alertForWhopEvent("refund.created", {}).title, "MOTIF: Refund created");
  assert.equal(alertForWhopEvent("dispute.created", {}).title, "MOTIF: Dispute opened");
  const c = alertForWhopEvent("membership.cancel_at_period_end_changed", {
    user: { email: "x@y.z" },
    cancel_at_period_end: true,
  });
  assert.match(c.content, /will cancel at period end/);
});

test("noisy or unknown events are skipped", () => {
  assert.equal(alertForWhopEvent("payment.pending", {}), null);
  assert.equal(alertForWhopEvent("something.else", {}), null);
});

test("sign-up and plan choice alerts", () => {
  assert.equal(alertForSignup("a@b.co", "Ali").content, "Ali | a@b.co");
  assert.equal(alertForSignup().content, "A new user signed up");
  assert.equal(alertForPlanChoice("a@b.co", "free"), null);
  assert.match(alertForPlanChoice("a@b.co", "yearly").content, /yearly plan/);
});
