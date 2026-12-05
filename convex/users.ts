import { actionGeneric, internalMutationGeneric, makeFunctionReference, mutationGeneric, queryGeneric } from "convex/server";
import { v } from "convex/values";
import { entitlementsFor } from "./entitlements";
import { alertForPlanChoice, alertForSignup } from "./notifyFormat";
import { applyWhopToStore } from "./whopEvents";

const notifyRef = makeFunctionReference<"action", { title: string; content: string }, unknown>("notify:send");

async function findUser(ctx: any, tokenIdentifier: string) {
  return ctx.db.query("users").withIndex("by_token", (q: any) => q.eq("tokenIdentifier", tokenIdentifier)).unique();
}

export const me = queryGeneric({
  args: {},
  handler: async (ctx) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) return null;
    const user = await findUser(ctx, identity.tokenIdentifier);
    const base = user ? { plan: user.plan ?? null, planStatus: user.planStatus ?? null, cancelAtPeriodEnd: user.cancelAtPeriodEnd ?? false } : { plan: null, planStatus: null, cancelAtPeriodEnd: false };
    // Computed here from the verified subscription state; the client only displays it.
    return { ...base, entitlements: entitlementsFor(base) };
  },
});

// Creates the user row on first sign-in. Stores only the WorkOS id, email and name.
export const store = mutationGeneric({
  args: {},
  handler: async (ctx) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) throw new Error("Not signed in");
    const existing = await findUser(ctx, identity.tokenIdentifier);
    if (existing) return existing._id;
    const id = await ctx.db.insert("users", {
      tokenIdentifier: identity.tokenIdentifier,
      workosUserId: identity.subject,
      email: identity.email,
      name: identity.name,
    });
    await ctx.scheduler.runAfter(0, notifyRef, alertForSignup(identity.email, identity.name));
    return id;
  },
});

export const choosePlan = mutationGeneric({
  args: { plan: v.union(v.literal("free"), v.literal("monthly"), v.literal("yearly")) },
  handler: async (ctx, { plan }) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) throw new Error("Not signed in");
    const user = await findUser(ctx, identity.tokenIdentifier);
    if (!user) throw new Error("User not found");
    await ctx.db.patch(user._id, {
      plan,
      // Paid plans are coming soon: record the choice, do not charge, keep free access.
      planStatus: plan === "free" ? "active" : "coming_soon",
      planChosenAt: Date.now(),
    });
    const alert = alertForPlanChoice(user.email, plan);
    if (alert) await ctx.scheduler.runAfter(0, notifyRef, alert);
  },
});

// Removes the signed-in user's row.
export const removeMe = mutationGeneric({
  args: {},
  handler: async (ctx) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) throw new Error("Not signed in");
    const user = await findUser(ctx, identity.tokenIdentifier);
    if (user) await ctx.db.delete(user._id);
  },
});

const removeMeRef = makeFunctionReference<"mutation", Record<string, never>, null>("users:removeMe");

// Deletes the account: our user row, then the WorkOS user when WORKOS_API_KEY is set in the Convex env.
export const deleteAccount = actionGeneric({
  args: {},
  handler: async (ctx) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) throw new Error("Not signed in");
    await ctx.runMutation(removeMeRef, {});
    const key = process.env.WORKOS_API_KEY;
    let workosDeleted = false;
    if (key) {
      const res = await fetch(`https://api.workos.com/user_management/users/${encodeURIComponent(identity.subject)}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${key}` },
      });
      workosDeleted = res.ok;
    }
    return { workosDeleted };
  },
});

// Called by the Whop webhook (convex/http.ts). One mutation = one transaction, so the idempotency check and the
// entitlement change cannot diverge. Matching order: Whop membership id, Whop user id, then email (first link only).
// Events older than the last applied one are ignored, and a same-instant loss of access beats a grant.
export const applyWhop = internalMutationGeneric({
  args: {
    webhookId: v.string(),
    type: v.string(),
    membershipId: v.optional(v.string()),
    whopUserId: v.optional(v.string()),
    email: v.optional(v.string()),
    plan: v.optional(v.union(v.literal("free"), v.literal("monthly"), v.literal("yearly"))),
    planStatus: v.optional(v.union(v.literal("active"), v.literal("inactive"), v.literal("past_due"))),
    cancelAtPeriodEnd: v.optional(v.boolean()),
    eventAt: v.number(),
  },
  handler: async (ctx, a) => {
    const db = ctx.db;
    return applyWhopToStore(
      {
        seen: async (webhookId) => Boolean(await db.query("whopEvents").withIndex("by_webhook", (q: any) => q.eq("webhookId", webhookId)).first()),
        byMembership: (id) => db.query("users").withIndex("by_whop_membership", (q: any) => q.eq("whopMembershipId", id)).first(),
        byWhopUser: (id) => db.query("users").withIndex("by_whop_user", (q: any) => q.eq("whopUserId", id)).first(),
        byEmail: (email) => db.query("users").withIndex("by_email", (q: any) => q.eq("email", email)).first(),
        allUsers: () => db.query("users").collect(),
        patch: (id, fields) => db.patch(id, fields),
        record: async (row) => { await db.insert("whopEvents", { ...row, at: Date.now() }); },
      },
      a,
    );
  },
});
