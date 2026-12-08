import { actionGeneric, internalMutationGeneric, makeFunctionReference } from "convex/server";
import { v } from "convex/values";
import { LOGO_TYPES, MAX_LOGO_BYTES, finish, mapScrape, parseSiteUrl, type AutofillResult } from "./siteAutofillFormat";

// "Fill from website" through Firecrawl. The key lives only in the Convex env (FIRECRAWL_API_KEY).
// Without the key, or on any failure, this returns { ok: false } and the app uses its own local fetch.
// The shared free quota is protected by a hard cap on calls per hour and per day (counted here, in Convex).
const HOUR_CAP = 30;
const DAY_CAP = 300;

const takeRef = makeFunctionReference<"mutation", { now: number; hourCap: number; dayCap: number }, boolean>("siteAutofill:take");

export const take = internalMutationGeneric({
  args: { now: v.number(), hourCap: v.number(), dayCap: v.number() },
  handler: async (ctx, { now, hourCap, dayCap }) => {
    const rows = await ctx.db.query("autofillUsage").withIndex("by_at", (q: any) => q.gte("at", now - 86_400_000)).collect();
    if (rows.length >= dayCap) return false;
    if (rows.filter((r: any) => r.at >= now - 3_600_000).length >= hourCap) return false;
    await ctx.db.insert("autofillUsage", { at: now });
    // Keep the table small: drop rows older than two days.
    const old = await ctx.db.query("autofillUsage").withIndex("by_at", (q: any) => q.lt("at", now - 172_800_000)).take(50);
    for (const r of old) await ctx.db.delete(r._id);
    return true;
  },
});

async function fetchLogo(logoUrl: string): Promise<{ logo: string; logoType: string }> {
  const none = { logo: "", logoType: "" };
  if (!logoUrl) return none;
  if (logoUrl.startsWith("data:")) {
    const m = /^data:([a-z+\/]+);base64,([A-Za-z0-9+\/=]+)$/i.exec(logoUrl);
    if (m && LOGO_TYPES.has(m[1].toLowerCase()) && m[2].length < MAX_LOGO_BYTES * 1.4) return { logo: logoUrl, logoType: m[1].toLowerCase() };
    return none;
  }
  let u: URL;
  try { u = new URL(logoUrl); } catch { return none; }
  if (u.protocol !== "https:") return none;
  try {
    const res = await fetch(u.href, { redirect: "error", signal: AbortSignal.timeout(8000), headers: { accept: "image/*" } });
    const type = (res.headers.get("content-type") || "").split(";")[0].trim().toLowerCase();
    if (!res.ok || !LOGO_TYPES.has(type)) return none;
    const buf = new Uint8Array(await res.arrayBuffer());
    if (!buf.length || buf.length > MAX_LOGO_BYTES) return none;
    let bin = "";
    for (let i = 0; i < buf.length; i += 0x8000) bin += String.fromCharCode(...buf.subarray(i, i + 0x8000));
    return { logo: `data:${type};base64,${btoa(bin)}`, logoType: type };
  } catch { return none; }
}

export const autofill = actionGeneric({
  args: { url: v.string() },
  handler: async (ctx, { url }): Promise<{ ok: true; result: AutofillResult } | { ok: false; reason: string }> => {
    const key = process.env.FIRECRAWL_API_KEY;
    if (!key) return { ok: false, reason: "not configured" };
    const site = parseSiteUrl(url);
    if (!site) return { ok: false, reason: "bad url" };
    if (!(await ctx.runMutation(takeRef, { now: Date.now(), hourCap: HOUR_CAP, dayCap: DAY_CAP }))) return { ok: false, reason: "quota" };
    try {
      const res = await fetch("https://api.firecrawl.dev/v2/scrape", {
        method: "POST",
        headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
        body: JSON.stringify({ url: site.href, formats: ["branding"], onlyMainContent: false, timeout: 30000 }),
        signal: AbortSignal.timeout(40000),
      });
      if (!res.ok) return { ok: false, reason: `firecrawl ${res.status}` };
      const body: any = await res.json();
      if (!body?.success || (body.data?.metadata?.statusCode && body.data.metadata.statusCode >= 400)) return { ok: false, reason: "fetch failed" };
      const base = mapScrape(body.data, site.hostname);
      const { logo, logoType } = await fetchLogo(base.logoUrl);
      const result = finish(base, logo, logoType);
      if (!result.name && !result.tagline && !result.colors.length && !result.logo) return { ok: false, reason: "nothing found" };
      return { ok: true, result };
    } catch {
      return { ok: false, reason: "error" };
    }
  },
});
