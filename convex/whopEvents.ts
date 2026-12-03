// Pure Whop webhook logic (issue #186). No Convex imports so tests/whop-events.test.mjs
// can load this file directly. convex/http.ts and convex/users.ts call into it.

export type PlanKey = "free" | "monthly" | "yearly";
export type PlanStatus = "active" | "coming_soon" | "inactive" | "past_due";
export type PlanEnv = { monthly?: string; yearly?: string };

function b64ToBytes(b64: string): Uint8Array {
  const bin = atob(b64);
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
}

async function hmacB64(keyBytes: Uint8Array, data: string): Promise<string> {
  const key = await crypto.subtle.importKey("raw", keyBytes as BufferSource, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = new Uint8Array(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(data)));
  let s = "";
  for (const b of sig) s += String.fromCharCode(b);
  return btoa(s);
}

/** Standard Webhooks verification (Whop uses this spec). Secret as whsec_<base64> or raw text. 5 minute tolerance. */
export async function verifyWebhook(secret: string, id: string, ts: string, body: string, header: string, nowMs = Date.now()): Promise<boolean> {
  if (!secret || !id || !ts || !header) return false;
  if (!Number.isFinite(Number(ts)) || Math.abs(nowMs / 1000 - Number(ts)) > 300) return false;
  const candidates: Uint8Array[] = [new TextEncoder().encode(secret)];
  try { candidates.unshift(b64ToBytes(secret.replace(/^whsec_/, ""))); } catch { /* not base64 */ }
  const given = header.split(" ").map((p) => p.split(",")[1]).filter(Boolean);
  for (const key of candidates) {
    const expected = await hmacB64(key, `${id}.${ts}.${body}`);
    if (given.includes(expected)) return true;
  }
  return false;
}

export function planFromWhop(data: Record<string, any>, env: PlanEnv): "monthly" | "yearly" | null {
  const id: string | undefined = data?.plan?.id ?? data?.plan_id;
  if (!id) return null;
  if (env.yearly && id === env.yearly) return "yearly";
  if (env.monthly && id === env.monthly) return "monthly";
  return null;
}

/** The event's own time in ms (so late or repeated deliveries can be ordered). Falls back to the delivery timestamp. */
export function eventTimeMs(event: Record<string, any>, deliveryTsSeconds?: string): number {
  const raw = event?.timestamp ?? event?.data?.updated_at ?? event?.data?.created_at;
  const parsed = typeof raw === "number" ? (raw < 1e12 ? raw * 1000 : raw) : Date.parse(String(raw ?? ""));
  if (Number.isFinite(parsed)) return parsed;
  const d = Number(deliveryTsSeconds);
  return Number.isFinite(d) ? d * 1000 : Date.now();
}

export type PlanPatch = { plan?: PlanKey; planStatus?: PlanStatus; cancelAtPeriodEnd?: boolean };

/**
 * What a verified event does to a user's subscription. Returns null for events that do not change state.
 * Policy: access is on only while planStatus is "active". A cancel keeps access until the final
 * deactivation event (paid-through period). A refund or failed payment removes it.
 */
export function patchForWhopEvent(type: string, plan: "monthly" | "yearly"): PlanPatch | null {
  switch (type) {
    case "membership.activated":
    case "membership.went_valid":
    case "payment.succeeded":
      return { plan, planStatus: "active" };
    case "membership.deactivated":
    case "membership.went_invalid":
    case "refund.created":
      return { plan: "free", planStatus: "inactive", cancelAtPeriodEnd: false };
    case "payment.failed":
      return { plan, planStatus: "past_due" };
    default:
      return null;
  }
}

export function cancelFlagFromEvent(type: string, data: Record<string, any>): boolean | null {
  return type === "membership.cancel_at_period_end_changed" && typeof data?.cancel_at_period_end === "boolean" ? data.cancel_at_period_end : null;
}

/** Older events never overwrite newer state (out-of-order delivery). Equal times are safe to re-apply. */
export function isStale(lastEventAt: number | undefined, eventAt: number): boolean {
  return typeof lastEventAt === "number" && eventAt < lastEventAt;
}

/** Pro features are unlocked only by a server-verified active subscription. */
export function hasProAccess(user: { planStatus?: string | null; plan?: string | null } | null | undefined): boolean {
  return Boolean(user && user.planStatus === "active" && (user.plan === "monthly" || user.plan === "yearly"));
}
