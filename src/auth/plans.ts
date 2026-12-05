export type PlanId = "free" | "monthly" | "yearly";

export interface PlanDef {
  id: PlanId;
  /** Price in SAR per billing period: per month for monthly, per year for yearly. */
  priceSar: number;
  billedYearly: boolean;
  trialDays: number;
  /** Whop plan id (plan_...) for this plan, set at build time. Without it the plan stays "coming soon". */
  whopPlanId: string;
  comingSoon: boolean;
}

const env = import.meta.env as Record<string, string | undefined>;

// A plan can be configured with a plan id (plan_xxx) or with a Whop checkout link that contains one.
function planIdFrom(value: string | undefined): string {
  return (value || "").match(/plan_[A-Za-z0-9]+/)?.[0] || "";
}
/** "production" only when VITE_WHOP_ENV=production at build time; anything else is the Whop sandbox (no real money). */
export const WHOP_ENVIRONMENT: "sandbox" | "production" = env.VITE_WHOP_ENV === "production" ? "production" : "sandbox";

/**
 * Checkout is on for the Whop sandbox once plan ids are configured. Production payments stay off unless the build
 * also sets VITE_WHOP_ENABLE_PRODUCTION=true, which is a separate release decision (issue #198).
 */
export const PAYMENTS_ENABLED = WHOP_ENVIRONMENT === "sandbox" || env.VITE_WHOP_ENABLE_PRODUCTION === "true";
const monthlyPlanId = PAYMENTS_ENABLED ? planIdFrom(env.VITE_WHOP_PLAN_MONTHLY || env.VITE_WHOP_CHECKOUT_MONTHLY) : "";
const yearlyPlanId = PAYMENTS_ENABLED ? planIdFrom(env.VITE_WHOP_PLAN_YEARLY || env.VITE_WHOP_CHECKOUT_YEARLY) : "";

/** Checkout may open only when the server reports the same environment and plan ids as this build. */
export function checkoutAllowed(
  server: { ok: boolean; env?: string; plans?: { monthly: string; yearly: string } } | null | undefined,
  plan: PlanId,
): boolean {
  if (!server || !server.ok || server.env !== WHOP_ENVIRONMENT || !server.plans) return false;
  const def = PLANS.find((p) => p.id === plan);
  if (!def || !def.whopPlanId) return false;
  return plan === "monthly" ? server.plans.monthly === def.whopPlanId : plan === "yearly" ? server.plans.yearly === def.whopPlanId : false;
}

export const PLANS: PlanDef[] = [
  { id: "free", priceSar: 0, billedYearly: false, trialDays: 0, whopPlanId: "", comingSoon: false },
  { id: "monthly", priceSar: 50.99, billedYearly: false, trialDays: 7, whopPlanId: monthlyPlanId, comingSoon: !monthlyPlanId },
  { id: "yearly", priceSar: 100.99, billedYearly: true, trialDays: 7, whopPlanId: yearlyPlanId, comingSoon: !yearlyPlanId },
];
