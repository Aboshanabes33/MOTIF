import { httpActionGeneric, httpRouter, makeFunctionReference } from "convex/server";
import { alertForWhopEvent } from "./notifyFormat";
import { cancelFlagFromEvent, eventTimeMs, patchForWhopEvent, planFromWhop, verifyWebhook } from "./whopEvents";

const claimRef = makeFunctionReference<"mutation", { key: string }, boolean>("notify:claim");
const notifyRef = makeFunctionReference<"action", { title: string; content: string }, unknown>("notify:send");

const applyWhopRef = makeFunctionReference<
  "mutation",
  { email: string; plan?: "free" | "monthly" | "yearly"; planStatus?: "active" | "inactive" | "past_due"; cancelAtPeriodEnd?: boolean; eventAt: number },
  boolean
>("users:applyWhop");

const http = httpRouter();

http.route({
  path: "/whop",
  method: "POST",
  handler: httpActionGeneric(async (ctx, request) => {
    const secret = process.env.WHOP_WEBHOOK_SECRET;
    if (!secret) return new Response("not configured", { status: 503 });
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

    const email: string | undefined = data.user?.email ?? data.member?.user?.email ?? data.email;
    const type = String(event?.type || "");
    const plan = planFromWhop(data, { monthly: process.env.WHOP_PLAN_ID_MONTHLY, yearly: process.env.WHOP_PLAN_ID_YEARLY });
    const cancelFlag = cancelFlagFromEvent(type, data);
    // Only plans we configured (sandbox or production env, never both) can change a user's access.
    if (!email || !plan) return new Response("ignored", { status: 200 });

    const eventAt = eventTimeMs(event, request.headers.get("webhook-timestamp") || undefined);
    const patch = patchForWhopEvent(type, plan);
    if (patch) {
      await ctx.runMutation(applyWhopRef, { email, plan: patch.plan, planStatus: patch.planStatus as any, cancelAtPeriodEnd: patch.cancelAtPeriodEnd, eventAt });
    } else if (cancelFlag !== null) {
      await ctx.runMutation(applyWhopRef, { email, cancelAtPeriodEnd: cancelFlag, eventAt });
    }
    return new Response("ok", { status: 200 });
  }),
});

export default http;
