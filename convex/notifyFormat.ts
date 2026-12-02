// Pure helpers that turn a Whop webhook event into a short owner alert.
// No Convex imports so tests/notify-format.test.mjs can load this file directly.

export type Alert = { title: string; content: string };

type Json = Record<string, any>;

const MONEY_EVENTS: Record<string, string> = {
  "payment.succeeded": "Payment received",
  "payment.failed": "Payment failed",
  "payment.pending": "",
  "refund.created": "Refund created",
  "refund.updated": "",
  "dispute.created": "Dispute opened",
  "dispute.updated": "",
  "dispute_alert.created": "Dispute alert",
  "membership.went_valid": "New active membership",
  "membership.went_invalid": "Membership ended",
  "membership.cancel_at_period_end_changed": "Membership cancel setting changed",
  "membership.activated": "New active membership",
  "membership.deactivated": "Membership ended",
};

function money(data: Json): string {
  const amount = data.total ?? data.final_amount ?? data.amount ?? data.usd_total;
  const currency = String(data.currency ?? "").toUpperCase();
  if (typeof amount !== "number") return "";
  // Shown exactly as Whop sends it.
  return ` ${amount}${currency ? " " + currency : ""}`;
}

function who(data: Json): string {
  const u = data.user ?? data.member?.user ?? {};
  return u.email || u.username || u.name || data.email || "someone";
}

function plan(data: Json): string {
  return data.plan?.title || data.plan?.name || data.product?.title || data.product?.name || "";
}

export function alertForWhopEvent(type: string, data: Json): Alert | null {
  const title = MONEY_EVENTS[type];
  if (!title) return null;
  const p = plan(data);
  const parts = [who(data)];
  const m = money(data).trim();
  if (m) parts.push(m);
  if (p) parts.push(p);
  if (type === "membership.cancel_at_period_end_changed" && typeof data.cancel_at_period_end === "boolean") {
    parts.push(data.cancel_at_period_end ? "will cancel at period end" : "cancellation undone");
  }
  return { title: `MOTIF: ${title}`, content: parts.join(" | ") };
}

export function alertForSignup(email?: string | null, name?: string | null): Alert {
  return { title: "MOTIF: New sign-up", content: [name, email].filter(Boolean).join(" | ") || "A new user signed up" };
}

export function alertForPlanChoice(email: string | null | undefined, plan: string): Alert | null {
  if (plan === "free") return null;
  return { title: "MOTIF: Plan chosen", content: `${email || "A user"} picked the ${plan} plan (7-day trial)` };
}
