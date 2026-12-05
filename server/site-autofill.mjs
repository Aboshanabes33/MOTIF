// Website auto-fill for the first Brand. Runs only on a user click, on this computer, with no third-party service.
// The page is fetched as text and read with simple parsing. No page script is ever executed.
// Everything read from the page is untrusted: only short plain-text fields are returned.
import dns from "node:dns";
import http from "node:http";
import https from "node:https";
import net from "node:net";

export const AUTOFILL_LIMITS = Object.freeze({ timeoutMs: 8000, maxHtmlBytes: 1_500_000, maxLogoBytes: 2 * 1024 * 1024, maxRedirects: 4 });
const LOGO_TYPES = new Set(["image/png", "image/jpeg", "image/webp", "image/gif", "image/svg+xml"]);

function fail(code, message) { return Object.assign(new Error(message), { code, status: 400 }); }

/** True for addresses a public website must never resolve to (loopback, private, link-local, reserved). */
export function isBlockedAddress(address) {
  let ip = String(address || "").trim().toLowerCase();
  if (ip.startsWith("[") && ip.endsWith("]")) ip = ip.slice(1, -1);
  const zone = ip.indexOf("%");
  if (zone >= 0) ip = ip.slice(0, zone);
  const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/.exec(ip);
  if (mapped) ip = mapped[1];
  const mappedHex = /^::ffff:([0-9a-f]{1,4}):([0-9a-f]{1,4})$/.exec(ip);
  if (mappedHex) {
    const hi = parseInt(mappedHex[1], 16), lo = parseInt(mappedHex[2], 16);
    ip = `${hi >> 8}.${hi & 255}.${lo >> 8}.${lo & 255}`;
  }
  const kind = net.isIP(ip);
  if (kind === 4) {
    const [a, b, c] = ip.split(".").map(Number);
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 100 && b >= 64 && b <= 127) return true; // carrier-grade NAT
    if (a === 169 && b === 254) return true; // link-local, cloud metadata
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 192 && b === 0 && (c === 0 || c === 2)) return true;
    if (a === 198 && (b === 18 || b === 19)) return true;
    if (a === 198 && b === 51 && c === 100) return true;
    if (a === 203 && b === 0 && c === 113) return true;
    if (a >= 224) return true; // multicast, reserved, broadcast
    return false;
  }
  if (kind === 6) {
    if (ip === "::" || ip === "::1") return true;
    const first = parseInt(ip.split(":")[0] || "0", 16);
    if ((first & 0xfe00) === 0xfc00) return true; // unique local
    if ((first & 0xffc0) === 0xfe80) return true; // link-local
    if ((first & 0xff00) === 0xff00) return true; // multicast
    if (ip.startsWith("64:ff9b:") || ip.startsWith("2001:db8")) return true;
    return false;
  }
  return true; // not an IP at all: refuse
}

/** Parse and check a user-typed address. Returns a URL or throws. Hostnames are checked again at connect time. */
export function parsePublicUrl(input) {
  let raw = String(input || "").trim();
  if (!raw || raw.length > 2048) throw fail("URL_INVALID", "Enter a website address.");
  if (!/^[a-z][a-z0-9+.-]*:/i.test(raw)) raw = `https://${raw}`;
  let url;
  try { url = new URL(raw); } catch { throw fail("URL_INVALID", "That is not a valid website address."); }
  if (url.protocol !== "http:" && url.protocol !== "https:") throw fail("URL_SCHEME", "Only http and https addresses are allowed.");
  if (url.username || url.password) throw fail("URL_CREDENTIALS", "Addresses with a user name or password are not allowed.");
  const host = url.hostname.toLowerCase().replace(/\.$/, "");
  if (!host) throw fail("URL_INVALID", "That is not a valid website address.");
  if (host === "localhost" || host.endsWith(".localhost") || host.endsWith(".local") || host.endsWith(".internal")) throw fail("URL_BLOCKED", "Local addresses are not allowed.");
  const bare = host.startsWith("[") ? host.slice(1, -1) : host;
  if (net.isIP(bare) && isBlockedAddress(bare)) throw fail("URL_BLOCKED", "Local and private addresses are not allowed.");
  if (!net.isIP(bare) && !host.includes(".")) throw fail("URL_BLOCKED", "Enter a full website address.");
  return url;
}

/** DNS lookup that refuses a host if ANY resolved address is blocked, and pins the connection to what it checked. */
export function safeLookup(hostname, options, callback) {
  const cb = typeof options === "function" ? options : callback;
  const opts = typeof options === "object" && options ? options : {};
  dns.lookup(hostname, { ...opts, all: true, verbatim: true }, (err, addresses) => {
    if (err) return cb(err);
    if (!addresses.length || addresses.some((a) => isBlockedAddress(a.address))) {
      return cb(Object.assign(new Error("Address is not public"), { code: "URL_BLOCKED" }));
    }
    if (opts.all) return cb(null, addresses);
    return cb(null, addresses[0].address, addresses[0].family);
  });
}

/** Read one response body with a size cap and a timeout. No redirect is followed here. */
function requestOnce(url, { maxBytes, accept, lookup = safeLookup, timeoutMs = AUTOFILL_LIMITS.timeoutMs }) {
  return new Promise((resolve, reject) => {
    const mod = url.protocol === "https:" ? https : http;
    const req = mod.request(url, { method: "GET", lookup, headers: { accept, "user-agent": "MOTIF-brand-autofill/1.0", "accept-encoding": "identity" }, timeout: timeoutMs }, (res) => {
      const status = res.statusCode || 0;
      if (status >= 300 && status < 400 && res.headers.location) { res.resume(); return resolve({ status, location: String(res.headers.location) }); }
      const declared = Number(res.headers["content-length"] || 0);
      if (declared > maxBytes) { res.destroy(); return reject(fail("TOO_LARGE", "The page is too large.")); }
      const chunks = []; let size = 0;
      res.on("data", (chunk) => {
        size += chunk.length;
        if (size > maxBytes) { res.destroy(); reject(fail("TOO_LARGE", "The page is too large.")); return; }
        chunks.push(chunk);
      });
      res.on("end", () => resolve({ status, type: String(res.headers["content-type"] || "").split(";")[0].trim().toLowerCase(), body: Buffer.concat(chunks) }));
      res.on("error", reject);
    });
    const hard = setTimeout(() => req.destroy(fail("TIMEOUT", "The website took too long to answer.")), timeoutMs + 1000);
    req.on("timeout", () => req.destroy(fail("TIMEOUT", "The website took too long to answer.")));
    req.on("error", (err) => { clearTimeout(hard); reject(err.code === "URL_BLOCKED" ? fail("URL_BLOCKED", "That address is not public.") : err.status ? err : fail("FETCH_FAILED", "Could not reach the website.")); });
    req.on("close", () => clearTimeout(hard));
    req.end();
  });
}

/** Fetch with manual redirects. Every hop is checked again, including after DNS resolution. */
export async function fetchChecked(startUrl, opts) {
  let url = startUrl;
  for (let hop = 0; hop <= AUTOFILL_LIMITS.maxRedirects; hop += 1) {
    parsePublicUrl(url.href);
    const res = await requestOnce(url, opts);
    if (res.location) {
      try { url = new URL(res.location, url); } catch { throw fail("URL_INVALID", "The website sent a bad redirect."); }
      continue;
    }
    return { ...res, url };
  }
  throw fail("TOO_MANY_REDIRECTS", "The website redirected too many times.");
}

/** Short plain text only: tags, entities, control characters and extra spaces removed. */
export function cleanText(value, max) {
  const decoded = String(value ?? "")
    .replace(/<[^>]*>/g, " ")
    .replace(/&(amp|lt|gt|quot|#39|apos|nbsp);/gi, (_m, e) => ({ amp: "&", lt: "<", gt: ">", quot: '"', "#39": "'", apos: "'", nbsp: " " })[e.toLowerCase()])
    .replace(/&#(\d+);/g, (_m, n) => { const c = Number(n); return c > 31 && c < 65536 ? String.fromCharCode(c) : " "; });
  return decoded.replace(/[\u0000-\u001f\u007f<>`]/g, " ").replace(/\s+/g, " ").trim().slice(0, max);
}

function attr(tag, name) {
  const m = new RegExp(`\\b${name}\\s*=\\s*("([^"]*)"|'([^']*)'|([^\\s>]+))`, "i").exec(tag);
  return m ? (m[2] ?? m[3] ?? m[4] ?? "") : "";
}

export function normalizeHex(value) {
  const m = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(String(value || "").trim());
  if (!m) return "";
  const h = m[1].length === 3 ? m[1].split("").map((c) => c + c).join("") : m[1];
  return `#${h.toLowerCase()}`;
}

function isNeutral(hex) {
  const n = parseInt(hex.slice(1), 16);
  const r = n >> 16, g = (n >> 8) & 255, b = n & 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  return max - min < 24; // gray, white or black
}

/** Pull name, tagline, icons and colors out of HTML text. Pure function, easy to test. */
export function extractSiteInfo(html, baseUrl) {
  const text = String(html || "").slice(0, AUTOFILL_LIMITS.maxHtmlBytes);
  const head = text.replace(/<script[\s\S]*?<\/script>/gi, " ").replace(/<!--[\s\S]*?-->/g, " ");
  const metas = (head.match(/<meta\b[^>]*>/gi) || []).map((tag) => ({ key: (attr(tag, "property") || attr(tag, "name")).toLowerCase(), content: attr(tag, "content") }));
  const meta = (...keys) => { for (const k of keys) { const f = metas.find((m) => m.key === k && m.content); if (f) return f.content; } return ""; };
  const title = /<title\b[^>]*>([\s\S]*?)<\/title>/i.exec(head)?.[1] || "";
  let name = cleanText(meta("og:site_name", "application-name", "og:title"), 120);
  if (!name) name = cleanText(title, 120).split(/\s[|\-–—·:]\s/)[0].trim();
  const tagline = cleanText(meta("og:description", "description", "twitter:description"), 160);

  const icons = [];
  for (const tag of head.match(/<link\b[^>]*>/gi) || []) {
    const rel = attr(tag, "rel").toLowerCase();
    const href = attr(tag, "href");
    if (!href || !/\bicon\b|apple-touch-icon/.test(rel)) continue;
    let abs; try { abs = new URL(href, baseUrl); } catch { continue; }
    if (abs.protocol !== "http:" && abs.protocol !== "https:") continue;
    const size = Number((/(\d+)x\d+/.exec(attr(tag, "sizes")) || [])[1] || 0);
    icons.push({ url: abs.href, score: (rel.includes("apple-touch-icon") ? 1000 : 0) + (abs.pathname.endsWith(".svg") ? 600 : 0) + size });
  }
  icons.sort((a, b) => b.score - a.score);
  const og = meta("og:image", "twitter:image");
  const logoCandidates = icons.map((i) => i.url);
  try { if (og) logoCandidates.push(new URL(og, baseUrl).href); } catch { /* ignore */ }
  try { logoCandidates.push(new URL("/favicon.ico", baseUrl).href); } catch { /* ignore */ }

  const counts = new Map();
  const bump = (hex, weight) => { const h = normalizeHex(hex); if (h) counts.set(h, (counts.get(h) || 0) + weight); };
  const theme = normalizeHex(meta("theme-color", "msapplication-tilecolor"));
  if (theme && !isNeutral(theme)) bump(theme, 1000);
  const css = (head.match(/<style\b[^>]*>[\s\S]*?<\/style>/gi) || []).join("\n") + "\n" + (head.match(/\bstyle\s*=\s*"[^"]*"/gi) || []).join("\n");
  for (const m of css.matchAll(/#([0-9a-f]{6}|[0-9a-f]{3})\b/gi)) bump(m[0], 1);
  const colors = [...counts.entries()].filter(([hex]) => !isNeutral(hex)).sort((a, b) => b[1] - a[1]).map(([hex]) => hex).slice(0, 4);
  return { name, tagline, colors, logoCandidates: [...new Set(logoCandidates)].slice(0, 5), themeColor: theme };
}

/** Fetch a site and suggest Brand fields. Returns what was found and what was not. Saves nothing. */
export async function autofillFromSite(input, { lookup = safeLookup } = {}) {
  const start = parsePublicUrl(input);
  const page = await fetchChecked(start, { maxBytes: AUTOFILL_LIMITS.maxHtmlBytes, accept: "text/html,application/xhtml+xml", lookup });
  if (page.status < 200 || page.status >= 300) throw fail("FETCH_FAILED", `The website answered with status ${page.status}.`);
  if (page.type && !/html|xml/.test(page.type)) throw fail("NOT_HTML", "That address is not a web page.");
  const info = extractSiteInfo(page.body.toString("utf8"), page.url.href);
  let logo = "";
  let logoType = "";
  for (const candidate of info.logoCandidates) {
    try {
      const res = await fetchChecked(new URL(candidate), { maxBytes: AUTOFILL_LIMITS.maxLogoBytes, accept: "image/*", lookup });
      let type = res.type;
      if (type === "image/x-icon" || type === "image/vnd.microsoft.icon") continue; // .ico is not a stored logo type
      if (res.status < 200 || res.status >= 300 || !LOGO_TYPES.has(type) || !res.body.length) continue;
      logo = `data:${type};base64,${res.body.toString("base64")}`;
      logoType = type;
      break;
    } catch { /* try the next candidate */ }
  }
  const notFound = [];
  if (!info.name) notFound.push("name");
  if (!info.tagline) notFound.push("tagline");
  if (!logo) notFound.push("logo");
  if (!info.colors.length) notFound.push("colors");
  // SVG is returned only so the app can turn it into a PNG. The stored logo types do not change.
  return { name: info.name, tagline: info.tagline, colors: info.colors, logo, logoType, needsPng: logoType === "image/svg+xml", notFound, sourceHost: page.url.hostname };
}
