import { mutationGeneric, queryGeneric } from "convex/server";
import { v } from "convex/values";
import { can, type FeatureKey } from "./entitlements";
import { resolveBillingConfig } from "./whopEvents";

/** What the server is configured for. The client compares this with its own build before it opens checkout. */
export const config = queryGeneric({
  args: {},
  handler: async () => {
    const c = resolveBillingConfig({
      WHOP_ENV: process.env.WHOP_ENV,
      WHOP_WEBHOOK_SECRET: process.env.WHOP_WEBHOOK_SECRET,
      WHOP_PLAN_ID_MONTHLY: process.env.WHOP_PLAN_ID_MONTHLY,
      WHOP_PLAN_ID_YEARLY: process.env.WHOP_PLAN_ID_YEARLY,
    });
    return c.ok ? { ok: true as const, env: c.env, plans: c.plans } : { ok: false as const, reason: c.reason };
  },
});

/**
 * Server-side gate. Throws unless the signed-in user's verified subscription state grants the feature.
 * Call it from any Convex function that serves a Pro feature; UI state is never the check.
 */
export async function requireFeature(ctx: any, feature: FeatureKey) {
  const identity = await ctx.auth.getUserIdentity();
  if (!identity) throw new Error("Not signed in");
  const user = await ctx.db.query("users").withIndex("by_token", (q: any) => q.eq("tokenIdentifier", identity.tokenIdentifier)).unique();
  if (!can(user, feature)) throw new Error(`Upgrade required: ${feature}`);
  return user;
}

export const assertFeature = mutationGeneric({
  args: { feature: v.string() },
  handler: async (ctx, { feature }) => {
    await requireFeature(ctx, feature as FeatureKey);
    return true;
  },
});

