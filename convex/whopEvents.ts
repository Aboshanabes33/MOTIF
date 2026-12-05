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

/** Environment the server was configured for. Must be set explicitly; there is no default. */
export type WhopEnvName = "sandbox" | "production";
export type BillingConfig =
  | { ok: true; env: WhopEnvName; plans: { monthly: string; yearly: string } }
  | { ok: false; reason: string };

/**
 * Fails closed: billing is only usable when the environment is named explicitly and the webhook secret and both
 * plan ids are present. Anything else returns a reason and no plan ids, so no event can change access.
 */
export function resolveBillingConfig(e: { WHOP_ENV?: string; WHOP_WEBHOOK_SECRET?: string; WHOP_PLAN_ID_MONTHLY?: string; WHOP_PLAN_ID_YEARLY?: string }): BillingConfig {
  const env = (e.WHOP_ENV || "").trim().toLowerCase();
  if (env !== "sandbox" && env !== "production") return { ok: false, reason: "WHOP_ENV must be set to sandbox or production" };
  if (!e.WHOP_WEBHOOK_SECRET) return { ok: false, reason: "WHOP_WEBHOOK_SECRET is not set" };
  if (!e.WHOP_PLAN_ID_MONTHLY || !e.WHOP_PLAN_ID_YEARLY) return { ok: false, reason: "WHOP_PLAN_ID_MONTHLY and WHOP_PLAN_ID_YEARLY must both be set" };
  if (e.WHOP_PLAN_ID_MONTHLY === e.WHOP_PLAN_ID_YEARLY) return { ok: false, reason: "monthly and yearly plan ids must differ" };
  return { ok: true, env, plans: { monthly: e.WHOP_PLAN_ID_MONTHLY, yearly: e.WHOP_PLAN_ID_YEARLY } };
}

/** Provider identifiers carried by an event. Email is only a first-link fallback. */
export function identityFromWhop(data: Record<string, any>): { membershipId?: string; whopUserId?: string; email?: string } {
  const str = (x: unknown) => (typeof x === "string" && x ? x : undefined);
  const membershipId = str(data?.membership?.id) ?? str(data?.membership_id) ?? (typeof data?.id === "string" && data.id.startsWith("mem_") ? data.id : undefined);
  const whopUserId = str(data?.user?.id) ?? str(data?.member?.user?.id) ?? str(data?.user_id);
  const email = str(data?.user?.email) ?? str(data?.member?.user?.email) ?? str(data?.email);
  return { membershipId, whopUserId, email };
}

/** Same-instant tie-break: a loss of access outranks a grant, so a replay or reorder cannot re-grant. */
export function rankOfStatus(status: PlanStatus | undefined): number {
  if (status === "inactive") return 3;
  if (status === "past_due") return 2;
  return 1;
}

/** An event is applied unless it is older than the last applied one (or ties it with a weaker outcome). */
export function shouldApply(last: { at?: number; rank?: number } | undefined, eventAt: number, rank: number): boolean {
  if (!last || typeof last.at !== "number") return true;
  if (eventAt > last.at) return true;
  if (eventAt < last.at) return false;
  return rank >= (last.rank ?? 1);
}

export type PlanPatch = { plan?: PlanKey; planStatus?: PlanStatus; cancelAtPeriodEnd?: boolean };

/**
 * What a verified event does to a user's subscription. Returns null for events that do not change state.
 * Policy: access is on only while planStatus is "active". A cancel keeps access until the final
 * deactivation event (paid-through period). A refund, a dispute (chargeback) or a failed payment removes it.
 * A dispute that is later won gives no access back by itself: the next valid membership event does.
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
    case "dispute.created":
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

export type ApplyArgs = {
  webhookId: string;
  type: string;
  membershipId?: string;
  whopUserId?: string;
  email?: string;
  plan?: PlanKey;
  planStatus?: "active" | "inactive" | "past_due";
  cancelAtPeriodEnd?: boolean;
  eventAt: number;
};

/** Storage the apply logic needs. convex/users.ts backs it with ctx.db; tests back it with memory. */
export interface WhopStore {
  seen(webhookId: string): Promise<boolean>;
  byMembership(id: string): Promise<any | null>;
  byWhopUser(id: string): Promise<any | null>;
  byEmail(email: string): Promise<any | null>;
  allUsers(): Promise<any[]>;
  patch(userId: any, fields: Record<string, unknown>): Promise<void>;
  record(row: { webhookId: string; type: string; outcome: string }): Promise<void>;
}

export type ApplyOutcome = "applied" | "stale" | "duplicate" | "no_user";

/**
 * One transaction in Convex: the duplicate check and the entitlement change cannot diverge.
 * Match order: Whop membership id, Whop user id, then email (used to link ids the first time only).
 */
export async function applyWhopToStore(store: WhopStore, a: ApplyArgs, now = Date.now()): Promise<ApplyOutcome> {
  if (await store.seen(a.webhookId)) return "duplicate";
  let user: any = null;
  if (a.membershipId) user = await store.byMembership(a.membershipId);
  if (!user && a.whopUserId) user = await store.byWhopUser(a.whopUserId);
  if (!user && a.email) {
    const wanted = a.email.toLowerCase();
    user = (await store.byEmail(a.email)) ?? (await store.allUsers()).find((u: any) => (u.email || "").toLowerCase() === wanted) ?? null;
    // An email match never overrides an account already bound to a different Whop identity.
    if (user && ((user.whopUserId && a.whopUserId && user.whopUserId !== a.whopUserId) || (user.whopMembershipId && a.membershipId && user.whopMembershipId !== a.membershipId))) user = null;
  }
  // No account yet: not recorded, so a later redelivery can still apply once the user signs up.
  if (!user) return "no_user";

  const rank = rankOfStatus(a.planStatus);
  const last = { at: user.lastWhopEventAt, rank: user.lastWhopEventRank };
  const apply = a.planStatus === undefined && a.cancelAtPeriodEnd !== undefined ? !isStale(last.at, a.eventAt) : shouldApply(last, a.eventAt, rank);
  let outcome: ApplyOutcome = "stale";
  if (apply) {
    outcome = "applied";
    await store.patch(user._id, {
      ...(a.plan ? { plan: a.plan } : {}),
      ...(a.planStatus ? { planStatus: a.planStatus, lastWhopEventRank: rank } : {}),
      ...(a.cancelAtPeriodEnd !== undefined ? { cancelAtPeriodEnd: a.cancelAtPeriodEnd } : {}),
      ...(a.membershipId && !user.whopMembershipId ? { whopMembershipId: a.membershipId } : {}),
      ...(a.whopUserId && !user.whopUserId ? { whopUserId: a.whopUserId } : {}),
      lastWhopEventAt: a.eventAt,
      planChosenAt: now,
    });
  }
  await store.record({ webhookId: a.webhookId, type: a.type, outcome });
  return outcome;
}
