import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { startMotifServer } from "../server/motif-server.mjs";

const FAKE_WAV =
  "data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAIA+AAACABAAZGF0YQAAAAA=";
const TINY_PNG =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=";

async function withServer(fn) {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "motif-regression-"));
  const srv = await startMotifServer({
    host: "127.0.0.1",
    port: 0,
    dataDir,
    cleanInit: true,
  });
  try {
    await fn(srv, dataDir);
  } finally {
    await srv.close();
    fs.rmSync(dataDir, { recursive: true, force: true });
  }
}

function jsonHeaders() {
  return { "content-type": "application/json" };
}

test("malformed URLs return 400 without taking the local server down", async () => {
  await withServer(async (srv) => {
    const bad = await fetch(`${srv.url}/api/%`);
    assert.equal(bad.status, 400);
    assert.match((await bad.json()).error, /Malformed request URL/);

    const health = await fetch(`${srv.url}/api/health`);
    assert.equal(health.status, 200, "the server still answers after a malformed URL");
    assert.equal((await health.json()).ok, true);
  });
});

test("cross-site requests and non-JSON writes are rejected before routing", async () => {
  await withServer(async (srv) => {
    const port = new URL(srv.url).port;
    const host = new URL(srv.url).hostname;

    const crossOrigin = await fetch(`${srv.url}/api/health`, {
      headers: { origin: "https://evil.example" },
    });
    assert.equal(crossOrigin.status, 403);

    const crossSite = await fetch(`${srv.url}/api/health`, {
      headers: { "sec-fetch-site": "cross-site" },
    });
    assert.equal(crossSite.status, 403);

    // DNS rebinding: a page on the internet resolving to 127.0.0.1 still sends
    // its own Host header. fetch() forbids overriding Host, so use http.request.
    const reboundStatus = await new Promise((resolve, reject) => {
      const req = http.request(
        { host, port, path: "/api/health", headers: { host: "evil.example" } },
        (res) => {
          res.resume();
          resolve(res.statusCode);
        },
      );
      req.on("error", reject);
      req.end();
    });
    assert.equal(reboundStatus, 403);

    const wrongType = await fetch(`${srv.url}/api/brands`, {
      method: "POST",
      headers: { "content-type": "text/plain" },
      body: JSON.stringify({ name: "Sneaky" }),
    });
    assert.equal(wrongType.status, 415);
  });
});

test("brand ids and timestamps are stable and duplicates are refused", async () => {
  await withServer(async (srv) => {
    const created = await fetch(`${srv.url}/api/brands`, {
      method: "POST",
      headers: jsonHeaders(),
      body: JSON.stringify({ id: "brand_chosen_by_client", name: "Stable Brand", logo: TINY_PNG }),
    }).then((r) => r.json());
    assert.notEqual(created.brand.id, "brand_chosen_by_client", "the store allocates brand ids");
    assert.match(created.brand.id, /^b_[0-9a-f]{10}$/);

    const first = await fetch(`${srv.url}/api/prefs`).then((r) => r.json());
    await new Promise((resolve) => setTimeout(resolve, 15));
    const second = await fetch(`${srv.url}/api/prefs`).then((r) => r.json());
    assert.equal(first.brands[0].createdAt, second.brands[0].createdAt);
    assert.equal(
      first.brands[0].updatedAt,
      second.brands[0].updatedAt,
      "reading prefs must not rewrite brand timestamps",
    );

    const duplicate = await fetch(`${srv.url}/api/prefs`, {
      method: "PUT",
      headers: jsonHeaders(),
      body: JSON.stringify({
        brands: [
          { ...first.brands[0], name: "First copy" },
          { ...first.brands[0], name: "Second copy" },
        ],
      }),
    });
    assert.equal(duplicate.status, 400);
    assert.equal((await duplicate.json()).code, "BRAND_ID_DUPLICATE");

    const svg = await fetch(`${srv.url}/api/brands`, {
      method: "POST",
      headers: jsonHeaders(),
      body: JSON.stringify({
        name: "SVG Brand",
        logo: "data:image/svg+xml;base64,PHN2Zy8+",
      }),
    });
    assert.equal(svg.status, 400, "SVG logos are not accepted");

    const prefsWrite = await fetch(`${srv.url}/api/prefs`, {
      method: "PUT",
      headers: jsonHeaders(),
      body: JSON.stringify({
        designTokens: { accent: "#2f7268" },
        nested: { apiKey: "drop-me", label: "keep-me" },
      }),
    }).then((r) => r.json());
    assert.deepEqual(prefsWrite.designTokens, { accent: "#2f7268" }, "designTokens is a legitimate key");
    assert.equal(prefsWrite.nested.apiKey, undefined);
    assert.equal(prefsWrite.nested.label, "keep-me");
  });
});

test("project resolution and agent edit metadata are normalized on create and update", async () => {
  await withServer(async (srv) => {
    const created = await fetch(`${srv.url}/api/projects`, {
      method: "POST",
      headers: jsonHeaders(),
      body: JSON.stringify({
        name: "Guarded Project",
        resolution: { evil: true },
        aiEdit: {
          engine: "evil",
          evil: true,
          scenes: "not-an-array",
          captions: [1, "kept caption"],
          stats: { scenes: "NaN" },
        },
      }),
    });
    assert.equal(created.status, 201);
    const { project } = await created.json();
    assert.equal(typeof project.resolution, "string");
    assert.equal(project.resolution, "1080×1920");
    assert.equal(project.aiEdit.engine, "remotion");
    assert.equal(project.aiEdit.evil, undefined);
    assert.ok(Array.isArray(project.aiEdit.scenes));
    assert.deepEqual(project.aiEdit.captions, ["kept caption"]);
    assert.equal(project.aiEdit.stats.scenes, 0);

    const patched = await fetch(`${srv.url}/api/projects/${project.id}`, {
      method: "PATCH",
      headers: jsonHeaders(),
      body: JSON.stringify({
        resolution: { stillEvil: true },
        aiEdit: { captions: "not-an-array", evil: true },
      }),
    }).then((r) => r.json());
    assert.equal(patched.project.resolution, "1080×1920", "a bad patch keeps the previous resolution");
    assert.deepEqual(patched.project.aiEdit.captions, ["kept caption"]);
    assert.equal(patched.project.aiEdit.evil, undefined);

    const updated = await fetch(`${srv.url}/api/projects/${project.id}`, {
      method: "PATCH",
      headers: jsonHeaders(),
      body: JSON.stringify({ resolution: "3840×2160" }),
    }).then((r) => r.json());
    assert.equal(updated.project.resolution, "3840×2160");
  });
});

test("voice-note audio supports range requests used by media previews", async () => {
  await withServer(async (srv) => {
    const { voiceNote } = await fetch(`${srv.url}/api/voice-notes`, {
      method: "POST",
      headers: jsonHeaders(),
      body: JSON.stringify({ title: "Range check", audioBase64: FAKE_WAV }),
    }).then((r) => r.json());

    const audioUrl = `${srv.url}/api/voice-notes/${voiceNote.id}/audio`;
    const full = await fetch(audioUrl);
    assert.equal(full.status, 200);
    const total = Number(full.headers.get("content-length"));

    const partial = await fetch(audioUrl, { headers: { range: "bytes=0-9" } });
    assert.equal(partial.status, 206);
    assert.equal(partial.headers.get("content-range"), `bytes 0-9/${total}`);
    assert.equal(partial.headers.get("accept-ranges"), "bytes");
    assert.equal((await partial.arrayBuffer()).byteLength, 10);

    const suffix = await fetch(audioUrl, { headers: { range: "bytes=-4" } });
    assert.equal(suffix.status, 206);
    assert.equal(suffix.headers.get("content-range"), `bytes ${total - 4}-${total - 1}/${total}`);

    const invalid = await fetch(audioUrl, { headers: { range: "bytes=999999-" } });
    assert.equal(invalid.status, 416);

    const head = await fetch(audioUrl, { method: "HEAD" });
    assert.equal(head.status, 200);
    assert.equal(head.headers.get("content-length"), String(total));
    assert.equal((await head.arrayBuffer()).byteLength, 0);
  });
});
