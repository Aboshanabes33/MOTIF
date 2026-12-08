// Pure helpers for the Firecrawl-backed "Fill from website". No network, no secrets here.

export type AutofillResult = {
  name: string;
  tagline: string;
  colors: string[];
  logo: string;
  logoType: string;
  needsPng: boolean;
  notFound: string[];
  sourceHost: string;
};

const HEX = /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i;
export const LOGO_TYPES = new Set(["image/png", "image/jpeg", "image/webp", "image/svg+xml"]);
export const MAX_LOGO_BYTES = 512 * 1024;

const clean = (s: unknown, max: number): string => (typeof s === "string" ? s.replace(/\s+/g, " ").trim().slice(0, max) : "");

function hex6(c: string): string {
  const m = c.trim().toLowerCase();
  if (m.length === 4) return "#" + m[1] + m[1] + m[2] + m[2] + m[3] + m[3];
  return m;
}

/** Accepts only an https website address. The app already checks again before it fetches anything itself. */
export function parseSiteUrl(input: unknown): URL | null {
  let raw = typeof input === "string" ? input.trim() : "";
  if (!raw || raw.length > 300) return null;
  if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(raw)) raw = "https://" + raw;
  let u: URL;
  try { u = new URL(raw); } catch { return null; }
  if (u.protocol !== "https:" && u.protocol !== "http:") return null;
  if (u.username || u.password) return null;
  const h = u.hostname.toLowerCase();
  if (!h.includes(".") || h.endsWith(".local") || h.endsWith(".internal") || /^[\d.]+$/.test(h) || h.includes(":") || h.startsWith("[")) return null;
  u.protocol = "https:";
  return u;
}

/** The brand colors in the order the app wants them: main colors first, UI neutrals last, at most 4. */
export function pickColors(colors: Record<string, unknown> | undefined): string[] {
  if (!colors) return [];
  const out: string[] = [];
  for (const k of ["primary", "secondary", "accent", "link"]) {
    const v = colors[k];
    if (typeof v === "string" && HEX.test(v.trim())) {
      const h = hex6(v);
      if (!out.includes(h)) out.push(h);
    }
  }
  return out.slice(0, 4);
}

export function logoUrlFrom(branding: Record<string, any> | undefined): string {
  const a = branding?.logo;
  const b = branding?.images?.logo;
  for (const c of [a, b]) if (typeof c === "string" && c) return c.slice(0, 200000);
  return "";
}

/** Turns a Firecrawl scrape result into the same shape the local fetch returns. The logo is attached later. */
export function mapScrape(data: Record<string, any> | undefined, host: string): Omit<AutofillResult, "logo" | "logoType" | "needsPng" | "notFound"> & { logoUrl: string } {
  const b = (data?.branding ?? {}) as Record<string, any>;
  const md = (data?.metadata ?? {}) as Record<string, any>;
  const name = clean(b.brandName, 80) || clean(md.ogSiteName, 80) || clean(md["og:site_name"], 80);
  const tagline = clean(md.ogDescription, 140) || clean(md.description, 140);
  return { name, tagline, colors: pickColors(b.colors), logoUrl: logoUrlFrom(b), sourceHost: host };
}

export function finish(base: ReturnType<typeof mapScrape>, logo: string, logoType: string): AutofillResult {
  const notFound: string[] = [];
  if (!base.name) notFound.push("name");
  if (!base.tagline) notFound.push("tagline");
  if (!logo) notFound.push("logo");
  if (!base.colors.length) notFound.push("colors");
  return { name: base.name, tagline: base.tagline, colors: base.colors, logo, logoType, needsPng: logoType === "image/svg+xml", notFound, sourceHost: base.sourceHost };
}
