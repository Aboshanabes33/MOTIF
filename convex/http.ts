import { httpActionGeneric, httpRouter, makeFunctionReference } from "convex/server";
import { alertForWhopEvent } from "./notifyFormat";
import { cancelFlagFromEvent, eventTimeMs, identityFromWhop, patchForWhopEvent, planFromWhop, resolveBillingConfig, verifyWebhook } from "./whopEvents";

const claimRef = makeFunctionReference<"mutation", { key: string }, boolean>("notify:claim");
const notifyRef = makeFunctionReference<"action", { title: string; content: string }, unknown>("notify:send");

const applyWhopRef = makeFunctionReference<
  "mutation",
  { webhookId: string; type: string; membershipId?: string; whopUserId?: string; email?: string; plan?: "free" | "monthly" | "yearly"; planStatus?: "active" | "inactive" | "past_due"; cancelAtPeriodEnd?: boolean; eventAt: number },
  string
>("users:applyWhop");

const http = httpRouter();

http.route({
  path: "/whop",
  method: "POST",
  handler: httpActionGeneric(async (ctx, request) => {
    // Fail closed: no named environment, secret or plan ids means no event is accepted.
    const config = resolveBillingConfig({
      WHOP_ENV: process.env.WHOP_ENV,
      WHOP_WEBHOOK_SECRET: process.env.WHOP_WEBHOOK_SECRET,
      WHOP_PLAN_ID_MONTHLY: process.env.WHOP_PLAN_ID_MONTHLY,
      WHOP_PLAN_ID_YEARLY: process.env.WHOP_PLAN_ID_YEARLY,
    });
    if (!config.ok) return new Response("not configured", { status: 503 });
    const secret = process.env.WHOP_WEBHOOK_SECRET as string;
    const body = await request.text();
    const ok = await verifyWebhook(
      secret,
      request.headers.get("webhook-id") || "",
      request.headers.get("webhook-timestamp") || "",
      body,
      request.headers.get("webhook-signature") || "",
    );
    if (!ok) return new Response("bad signature", { status: 401 });

    const event = JSON.parse(body);
    const data = event?.data ?? {};
    // Owner alert (Whop push). Runs before the plan matching below so every payment,
    // refund, dispute and membership event is reported, and never blocks the plan update.
    try {
      const alert = alertForWhopEvent(String(event?.type || ""), data);
      const dedupe = request.headers.get("webhook-id") || "";
      if (alert && dedupe && (await ctx.runMutation(claimRef, { key: dedupe }))) {
        await ctx.runAction(notifyRef, alert);
      }
    } catch (err) {
      console.error("owner alert failed", err);
    }

    const type = String(event?.type || "");
    const webhookId = request.headers.get("webhook-id") || "";
    const { membershipId, whopUserId, email } = identityFromWhop(data);
    const plan = planFromWhop(data, config.plans);
    const cancelFlag = cancelFlagFromEvent(type, data);
    // Only plans we configured (sandbox or production env, never both) can change a user's access.
    if (!plan || (!email && !membershipId && !whopUserId)) return new Response("ignored", { status: 200 });

    const eventAt = eventTimeMs(event, request.headers.get("webhook-timestamp") || undefined);
    const patch = patchForWhopEvent(type, plan);
    const ids = { webhookId, type, membershipId, whopUserId, email, eventAt };
    if (patch) {
      await ctx.runMutation(applyWhopRef, { ...ids, plan: patch.plan, planStatus: patch.planStatus as any, cancelAtPeriodEnd: patch.cancelAtPeriodEnd });
    } else if (cancelFlag !== null) {
      await ctx.runMutation(applyWhopRef, { ...ids, cancelAtPeriodEnd: cancelFlag });
    }
    return new Response("ok", { status: 200 });
  }),
});

export default http;
