import fs from "node:fs";
import path from "node:path";

// Free plan allowance (spec): 1 brand and 1 video (video = project) in total, ever.
// Deleting does not give the allowance back: counters only go up.
export const FREE_LIMITS = Object.freeze({ brand: 1, project: 1 });

const LABELS = { brand: "brand", project: "video" };

function readJson(file) {
  try { return JSON.parse(fs.readFileSync(file, "utf8")); } catch { return {}; }
}

function nonNegInt(value) {
  const n = Number(value);
  return Number.isFinite(n) && n >= 0 ? Math.floor(n) : 0;
}

/**
 * Local usage ledger + plan state. The signed-in app pushes the plan from Convex (POST /api/entitlement)
 * and Convex keeps the same counters, so the numbers survive reinstalls and are shared across devices.
 * Limits apply once the app has reported a plan at least once (`enforced`); a bare dev server stays unlimited.
 */
export function createEntitlement(dataDir) {
  const file = path.join(dataDir, "usage.json");

  function load() {
    const raw = readJson(file);
    return {
      enforced: raw.enforced === true,
      plan: raw.plan === "paid" ? "paid" : "free",
      brandsCreated: nonNegInt(raw.brandsCreated),
      projectsCreated: nonNegInt(raw.projectsCreated),
    };
  }

  function save(state) {
    fs.mkdirSync(dataDir, { recursive: true });
    const tmp = `${file}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify({ ...state, updatedAt: new Date().toISOString() }, null, 2), "utf8");
    fs.renameSync(tmp, file);
  }

  function snapshot() {
    const s = load();
    return { ...s, limits: FREE_LIMITS };
  }

  /** Merge what the app knows (from Convex). Counters never go down. */
  function sync({ plan, brandsCreated, projectsCreated } = {}) {
    const s = load();
    s.enforced = true;
    if (plan === "paid" || plan === "free") s.plan = plan;
    s.brandsCreated = Math.max(s.brandsCreated, nonNegInt(brandsCreated));
    s.projectsCreated = Math.max(s.projectsCreated, nonNegInt(projectsCreated));
    save(s);
    return snapshot();
  }

  /** Throws a 402 PLAN_LIMIT error when the free allowance is used up. Call before creating. */
  function assertCanCreate(kind, currentCount = 0) {
    const s = load();
    if (!s.enforced || s.plan === "paid") return;
    const used = Math.max(kind === "brand" ? s.brandsCreated : s.projectsCreated, nonNegInt(currentCount));
    const limit = FREE_LIMITS[kind];
    if (used >= limit) {
      const label = LABELS[kind];
      throw Object.assign(
        new Error(
          `Free plan limit reached: ${limit} ${label} in total (deleting does not restore it). Subscribe in Settings > Account to create more. ` +
            `وصلت حد الباقة المجانية: ${kind === "brand" ? "براند واحد" : "فيديو واحد"} فقط، والحذف لا يعيده. اشترك من الإعدادات > الحساب للمتابعة.`,
        ),
        { status: 402, code: "PLAN_LIMIT", kind },
      );
    }
  }

  /** Count one created item. Call after a successful create. */
  function recordCreated(kind, currentCountBefore = 0) {
    const s = load();
    if (kind === "brand") s.brandsCreated = Math.max(s.brandsCreated, nonNegInt(currentCountBefore)) + 1;
    else s.projectsCreated = Math.max(s.projectsCreated, nonNegInt(currentCountBefore)) + 1;
    save(s);
  }

  return { snapshot, sync, assertCanCreate, recordCreated };
}
