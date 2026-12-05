// Free vs Creator Pro entitlement matrix (issue #184). Pure data and helpers, no Convex imports,
// so tests can load it and the UI can reuse the same keys. The server (Convex) enforces; the client
// only reads these flags to show the right upgrade prompt.
//
// PROPOSED matrix: it needs the owner's approval before any gate is wired. Prices and plan ids are
// NOT here: plan ids come from the Convex env and prices live in Whop.

export type Tier = "free" | "pro";

export type FeatureKey =
  | "connect_ai_provider" // BYOAI: never Pro-only
  | "core_editing"
  | "first_brand_and_video"
  | "multiple_brands"
  | "reusable_workflows"
  | "full_template_library"
  | "automation"
  | "advanced_brand_memory"
  | "extended_project_history";

export type FeatureRule = {
  tier: Tier;
  /** Why this belongs where it does. A gate with no rationale must not ship. */
  rationale: string;
  /** Concrete outcome shown in the upgrade prompt (never "more AI"). */
  outcome?: string;
};

export const FEATURES: Record<FeatureKey, FeatureRule> = {
  connect_ai_provider: { tier: "free", rationale: "Bring your own AI must work for everyone; MOTIF does not sell AI access." },
  core_editing: { tier: "free", rationale: "A complete, useful first experience, not a demo." },
  first_brand_and_video: { tier: "free", rationale: "One brand and one video in total (#179) is enough to reach the first result." },
  multiple_brands: { tier: "pro", rationale: "Agencies and multi-channel creators manage several brands; single creators do not need it.", outcome: "Run more than one brand, each with its own look and voice." },
  reusable_workflows: { tier: "pro", rationale: "Saves repeated setup across videos; value appears after the first few videos.", outcome: "Save an edit recipe once and reuse it on every new video." },
  full_template_library: { tier: "pro", rationale: "Breadth of ready styles; a starter set stays free.", outcome: "Start from the full set of ready-made styles." },
  automation: { tier: "pro", rationale: "Hands-off batches save hours for frequent publishers.", outcome: "Let MOTIF prepare a batch of videos without you clicking through each step." },
  advanced_brand_memory: { tier: "pro", rationale: "Deeper memory of tone and past choices pays off with many videos.", outcome: "MOTIF remembers your brand's tone and past choices across projects." },
  extended_project_history: { tier: "pro", rationale: "Long history is a storage and convenience feature.", outcome: "Go back to any earlier version of a project." },
};

export type Limits = { brands: number | null; videos: number | null };

/** null = unlimited. Free limits come from #179. */
export const LIMITS: Record<Tier, Limits> = {
  free: { brands: 1, videos: 1 },
  pro: { brands: null, videos: null },
};

/** Tier from the server-verified subscription state only. Mirrors hasProAccess in whopEvents.ts. */
export function tierOf(user: { planStatus?: string | null; plan?: string | null } | null | undefined): Tier {
  return user && user.planStatus === "active" && (user.plan === "monthly" || user.plan === "yearly") ? "pro" : "free";
}

export function can(user: Parameters<typeof tierOf>[0], feature: FeatureKey): boolean {
  return FEATURES[feature].tier === "free" || tierOf(user) === "pro";
}

export function limitsFor(user: Parameters<typeof tierOf>[0]): Limits {
  return LIMITS[tierOf(user)];
}

/** Everything the client needs to render gates and prompts. */
export function entitlementsFor(user: Parameters<typeof tierOf>[0]) {
  const features = Object.fromEntries((Object.keys(FEATURES) as FeatureKey[]).map((k) => [k, can(user, k)])) as Record<FeatureKey, boolean>;
  return { tier: tierOf(user), features, limits: limitsFor(user) };
}

/** Content for a contextual upgrade prompt, or null when the user already has the feature. */
export function upgradePromptFor(user: Parameters<typeof tierOf>[0], feature: FeatureKey): { feature: FeatureKey; outcome: string } | null {
  if (can(user, feature)) return null;
  return { feature, outcome: FEATURES[feature].outcome || FEATURES[feature].rationale };
}
