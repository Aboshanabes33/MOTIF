import test from "node:test";
import assert from "node:assert/strict";
import { validateAndNormalizeBrand, MOTION_STYLES } from "../server/store.mjs";
import { isBlockedAddress, parsePublicUrl, safeLookup, extractSiteInfo, cleanText, autofillFromSite } from "../server/site-autofill.mjs";

test("motionStyle: valid values, empty default, invalid rejected", () => {
  for (const style of MOTION_STYLES) assert.equal(validateAndNormalizeBrand({ name: "A", motionStyle: style }).motionStyle, style);
  assert.equal(validateAndNormalizeBrand({ name: "A", motionStyle: "CALM" }).motionStyle, "calm");
  assert.equal(validateAndNormalizeBrand({ name: "A" }).motionStyle, "");
  assert.equal(validateAndNormalizeBrand({ name: "A", motionStyle: "" }).motionStyle, "");
  assert.throws(() => validateAndNormalizeBrand({ name: "A", motionStyle: "wild" }), (e) => e.code === "BRAND_MOTION_INVALID");
  assert.throws(() => validateAndNormalizeBrand({ name: "A", motionStyle: 5 }), (e) => e.code === "BRAND_MOTION_INVALID");
});

test("existing Brand without motionStyle stays valid; logo types unchanged (no SVG)", () => {
  const old = { id: "b_old", name: "Old", tagline: "t", logo: "", colors: ["#112233"], audience: "", voice: "", channels: "", notes: "" };
  const b = validateAndNormalizeBrand(old, "b_old");
  assert.equal(b.motionStyle, "");
  assert.equal(b.name, "Old");
  assert.throws(() => validateAndNormalizeBrand({ name: "A", logo: "data:image/svg+xml;base64,PHN2Zz48L3N2Zz4=" }), (e) => e.code === "BRAND_LOGO_INVALID");
});

test("blocked addresses: loopback, private, link-local, mapped, unique local", () => {
  for (const ip of ["127.0.0.1", "10.0.0.5", "172.16.0.1", "172.31.255.1", "192.168.1.1", "169.254.169.254", "0.0.0.0", "100.64.0.1", "::1", "::", "fe80::1", "fd12::1", "::ffff:127.0.0.1", "::ffff:7f00:1", "224.0.0.1"]) {
    assert.equal(isBlockedAddress(ip), true, ip);
  }
  for (const ip of ["8.8.8.8", "1.1.1.1", "172.32.0.1", "2606:4700:4700::1111"]) assert.equal(isBlockedAddress(ip), false, ip);
});

test("parsePublicUrl: scheme, credentials, local names, private literals", () => {
  assert.equal(parsePublicUrl("example.com").href, "https://example.com/");
  for (const bad of ["ftp://example.com", "file:///etc/passwd", "javascript:alert(1)", "http://localhost:3000", "http://127.0.0.1", "http://[::1]/", "http://10.0.0.1/", "http://169.254.169.254/latest", "https://user:pw@example.com", "http://printer.local", "http://intranet", "", "http://0x7f000001/", "http://2130706433/"]) {
    assert.throws(() => parsePublicUrl(bad), (e) => /^URL_/.test(e.code), bad);
  }
});

test("safeLookup refuses a name that resolves to a loopback address", async () => {
  await assert.rejects(new Promise((resolve, reject) => safeLookup("localhost", {}, (err, addr) => (err ? reject(err) : resolve(addr)))), (e) => e.code === "URL_BLOCKED");
});

test("autofill refuses local server before any request", async () => {
  await assert.rejects(autofillFromSite("http://127.0.0.1:8795/"), (e) => e.code === "URL_BLOCKED");
});

test("extractSiteInfo reads title, meta, icons, theme color and CSS colors as short plain text", () => {
  const html = `<html><head><title>Acme Studio | Home</title>
  <meta property="og:site_name" content="Acme &amp; Co <script>alert(1)</script>">
  <meta name="description" content="We make   things.\u0000 Fast.">
  <meta name="theme-color" content="#E63946">
  <link rel="icon" href="/favicon-32.png" sizes="32x32"><link rel="apple-touch-icon" href="/apple.png" sizes="180x180">
  <link rel="icon" href="javascript:alert(1)">
  <style>a{color:#E63946} b{color:#1d3557} i{color:#1d3557} p{color:#ffffff;background:#000} u{color:#f1faee}</style>
  <script>var c = "#abcdef";</script></head><body></body></html>`;
  const info = extractSiteInfo(html, "https://acme.test/");
  assert.equal(info.name, "Acme & Co");
  assert.ok(!/[<>]/.test(info.name));
  assert.equal(info.tagline, "We make things. Fast.");
  assert.equal(info.colors[0], "#e63946");
  assert.ok(info.colors.includes("#1d3557"));
  assert.ok(!info.colors.includes("#ffffff") && !info.colors.includes("#000000") && !info.colors.includes("#abcdef"));
  assert.ok(info.colors.length <= 4);
  assert.equal(info.logoCandidates[0], "https://acme.test/apple.png");
  assert.ok(info.logoCandidates.every((u) => u.startsWith("https://")));
});

test("extractSiteInfo falls back to the title and reports missing pieces as empty", () => {
  const info = extractSiteInfo("<title>Only Title - Site</title>", "https://x.test/");
  assert.equal(info.name, "Only Title");
  assert.equal(info.tagline, "");
  assert.deepEqual(info.colors, []);
  assert.equal(cleanText("a".repeat(500), 160).length, 160);
});
