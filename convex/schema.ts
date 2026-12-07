import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

export default defineSchema({
  users: defineTable({
    tokenIdentifier: v.string(),
    workosUserId: v.string(),
    email: v.optional(v.string()),
    name: v.optional(v.string()),
    // Plan the user picked after signup. Paid plans are "coming soon": they are recorded as a
    // choice only and the account stays on the free tier until Whop sandbox payments are wired.
    plan: v.optional(v.union(v.literal("free"), v.literal("monthly"), v.literal("yearly"))),
    planStatus: v.optional(v.union(v.literal("active"), v.literal("coming_soon"), v.literal("inactive"), v.literal("past_due"))),
    // Set by verified Whop webhooks only. Pro access = planStatus "active".
    cancelAtPeriodEnd: v.optional(v.boolean()),
    lastWhopEventAt: v.optional(v.number()),
    planChosenAt: v.optional(v.number()),
    // Stable Whop identifiers, linked the first time an event matches by email. Later events match on these.
    whopMembershipId: v.optional(v.string()),
    whopUserId: v.optional(v.string()),
    lastWhopEventRank: v.optional(v.number()),
  })
    .index("by_token", ["tokenIdentifier"])
    .index("by_whop_membership", ["whopMembershipId"])
    .index("by_whop_user", ["whopUserId"])
    .index("by_email", ["email"]),
  // One row per Whop webhook id that was applied. Makes the entitlement change itself idempotent.
  whopEvents: defineTable({ webhookId: v.string(), type: v.string(), outcome: v.string(), at: v.number() }).index("by_webhook", ["webhookId"]),
  // Webhook ids already turned into owner alerts (dedupes Whop retries).
  notified: defineTable({ key: v.string(), at: v.number() }).index("by_key", ["key"]),
  // One row per Firecrawl "Fill from website" call. Used only to cap use of the shared free quota.
  autofillUsage: defineTable({ at: v.number() }).index("by_at", ["at"]),
});
