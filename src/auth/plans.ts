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
/** Whop checkout is on, in the Whop SANDBOX (no real money) unless VITE_WHOP_ENV=production. Paid plans still show "Coming soon" until VITE_WHOP_PLAN_MONTHLY / _YEARLY (sandbox plan ids) are set at build time. */
export const PAYMENTS_ENABLED = true;
const monthlyPlanId = PAYMENTS_ENABLED ? planIdFrom(env.VITE_WHOP_PLAN_MONTHLY || env.VITE_WHOP_CHECKOUT_MONTHLY) : "";
const yearlyPlanId = PAYMENTS_ENABLED ? planIdFrom(env.VITE_WHOP_PLAN_YEARLY || env.VITE_WHOP_CHECKOUT_YEARLY) : "";

/** "production" only when VITE_WHOP_ENV=production at build time; anything else is the Whop sandbox (no real money). */
export const WHOP_ENVIRONMENT: "sandbox" | "production" = env.VITE_WHOP_ENV === "production" ? "production" : "sandbox";

export const PLANS: PlanDef[] = [
  { id: "free", priceSar: 0, billedYearly: false, trialDays: 0, whopPlanId: "", comingSoon: false },
  { id: "monthly", priceSar: 50.99, billedYearly: false, trialDays: 7, whopPlanId: monthlyPlanId, comingSoon: !monthlyPlanId },
  { id: "yearly", priceSar: 100.99, billedYearly: true, trialDays: 7, whopPlanId: yearlyPlanId, comingSoon: !yearlyPlanId },
];
