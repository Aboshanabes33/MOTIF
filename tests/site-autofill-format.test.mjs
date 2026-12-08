import test from "node:test";
import assert from "node:assert/strict";
import { parseSiteUrl, pickColors, mapScrape, finish } from "../convex/siteAutofillFormat.ts";

test("parseSiteUrl accepts public sites and rejects local or odd addresses", () => {
  assert.equal(parseSiteUrl("example.com").href, "https://example.com/");
  assert.equal(parseSiteUrl("http://example.com/a").protocol, "https:");
  for (const bad of ["", "localhost", "http://127.0.0.1", "http://10.0.0.1/", "ftp://example.com", "https://u:p@example.com", "http://[::1]/", "x.local"]) assert.equal(parseSiteUrl(bad), null, bad);
});

test("pickColors keeps valid hex, expands short hex, drops duplicates and neutrals like background", () => {
  assert.deepEqual(pickColors({ primary: "#F60", secondary: "#ff6600", accent: "red", link: "#004E89", background: "#000000" }), ["#ff6600", "#004e89"]);
  assert.deepEqual(pickColors(undefined), []);
});

test("mapScrape and finish give the same shape as the local fetch and report what is missing", () => {
  const base = mapScrape({ branding: { brandName: "Acme", colors: { primary: "#112233" }, logo: "https://acme.test/l.svg" }, metadata: { description: "Tools for makers" } }, "acme.test");
  assert.equal(base.name, "Acme");
  assert.equal(base.tagline, "Tools for makers");
  const r = finish(base, "", "");
  assert.deepEqual(r.notFound, ["logo"]);
  assert.equal(r.needsPng, false);
  assert.equal(finish(base, "data:image/svg+xml;base64,AA==", "image/svg+xml").needsPng, true);
  assert.deepEqual(finish(mapScrape({}, "x.test"), "", "").notFound, ["name", "tagline", "logo", "colors"]);
});
