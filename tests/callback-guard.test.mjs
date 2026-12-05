import test from "node:test";
import assert from "node:assert/strict";
import { requestAllowed } from "../server/motif-server.mjs";
const base = { host: "127.0.0.1:8795" };
const r = (method, url, h) => ({ method, url, headers: { ...base, ...h } });
test("WorkOS callback (cross-site top-level GET navigation) is allowed", () => {
  assert.equal(requestAllowed(r("GET", "/?code=abc", { "sec-fetch-site": "cross-site", "sec-fetch-mode": "navigate", "sec-fetch-dest": "document" })), true);
});
test("cross-site API calls stay blocked", () => {
  const nav = { "sec-fetch-site": "cross-site", "sec-fetch-mode": "navigate", "sec-fetch-dest": "document" };
  assert.equal(requestAllowed(r("GET", "/api/workspace", nav)), false);
  assert.equal(requestAllowed(r("POST", "/?code=x", nav)), false);
  assert.equal(requestAllowed(r("GET", "/api/brands", { "sec-fetch-site": "cross-site", "sec-fetch-mode": "cors", "sec-fetch-dest": "empty" })), false);
  assert.equal(requestAllowed(r("GET", "/", { "sec-fetch-site": "cross-site", "sec-fetch-mode": "navigate", "sec-fetch-dest": "document", origin: "https://evil.example" })), false);
  assert.equal(requestAllowed({ method: "GET", url: "/", headers: { host: "evil.example", "sec-fetch-site": "cross-site", "sec-fetch-mode": "navigate", "sec-fetch-dest": "document" } }), false);
});
test("same-origin requests still pass", () => {
  assert.equal(requestAllowed(r("POST", "/api/brands", { "sec-fetch-site": "same-origin", origin: "http://127.0.0.1:8795" })), true);
});
