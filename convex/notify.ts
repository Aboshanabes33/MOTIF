import { internalActionGeneric, internalMutationGeneric } from "convex/server";
import { v } from "convex/values";

// Sends a push notification to the Hairo HQ team in the Whop app.
// Needs WHOP_ALERTS_API_KEY (app key with notification:create) in the Convex env.
// WHOP_ACCOUNT_ID is the business id (biz_...). Without the key this is a no-op.
export const send = internalActionGeneric({
  args: { title: v.string(), content: v.string() },
  handler: async (_ctx, { title, content }) => {
    const key = process.env.WHOP_ALERTS_API_KEY;
    const accountId = process.env.WHOP_ACCOUNT_ID;
    if (!key || !accountId) return { sent: false, reason: "not configured" };
    const res = await fetch("https://api.whop.com/api/v1/notifications", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json", "Api-Version-Date": "2026-11-25" },
      body: JSON.stringify({ account_id: accountId, title, content }),
    });
    if (!res.ok) console.error("whop notify failed", res.status);
    return { sent: res.ok };
  },
});

// Returns true the first time a key is seen, so webhook retries do not alert twice.
export const claim = internalMutationGeneric({
  args: { key: v.string() },
  handler: async (ctx, { key }) => {
    const seen = await ctx.db.query("notified").withIndex("by_key", (q: any) => q.eq("key", key)).first();
    if (seen) return false;
    await ctx.db.insert("notified", { key, at: Date.now() });
    return true;
  },
});
