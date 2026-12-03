import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createSetupManager } from "../server/setup.mjs";

const tmp = () => path.join(fs.mkdtempSync(path.join(os.tmpdir(), "motif-setup-")), "state.json");
function fakeSteps(world) {
  return [
    { id: "mcp", label: "MCP", check: () => ({ ok: world.mcp, detail: "MCP not registered" }), run: () => { world.runs.mcp++; world.mcp = true; } },
    { id: "engine", label: "Engine", needsConsent: true, check: () => ({ ok: world.engine, detail: "Engine missing" }), run: () => { world.runs.engine++; if (world.failEngine) throw new Error("network down"); world.engine = true; } },
  ];
}

test("fresh install: installs MCP, asks consent for the big download, then becomes ready", async () => {
  const world = { mcp: false, engine: false, runs: { mcp: 0, engine: 0 } };
  const m = createSetupManager({ stateFile: tmp(), steps: fakeSteps(world) });
  let s = await m.run({});
  assert.equal(s.ready, false);
  assert.equal(s.steps.find((x) => x.id === "mcp").status, "ready");
  assert.equal(s.steps.find((x) => x.id === "engine").status, "needs_consent");
  assert.equal(world.runs.engine, 0);
  s = await m.run({ consent: { engine: true } });
  assert.equal(s.ready, true);
});

test("already installed: nothing runs and state stays ready (idempotent)", async () => {
  const world = { mcp: true, engine: true, runs: { mcp: 0, engine: 0 } };
  const m = createSetupManager({ stateFile: tmp(), steps: fakeSteps(world) });
  await m.run({ consent: { engine: true } });
  const s = await m.run({ consent: { engine: true } });
  assert.deepEqual(world.runs, { mcp: 0, engine: 0 });
  assert.equal(s.ready, true);
});

test("interrupted setup is detected and re-run safely", async () => {
  const file = tmp();
  fs.writeFileSync(file, JSON.stringify({ version: 1, steps: { mcp: { status: "running", updatedAt: 1 } } }));
  const world = { mcp: false, engine: true, runs: { mcp: 0, engine: 0 } };
  const m = createSetupManager({ stateFile: file, steps: fakeSteps(world) });
  assert.equal((await m.status()).steps[0].status, "interrupted");
  const s = await m.run({});
  assert.equal(world.runs.mcp, 1);
  assert.equal(s.ready, true);
});

test("failure names the missing piece and a retry succeeds", async () => {
  const world = { mcp: true, engine: false, failEngine: true, runs: { mcp: 0, engine: 0 } };
  const m = createSetupManager({ stateFile: tmp(), steps: fakeSteps(world) });
  let s = await m.run({ consent: { engine: true } });
  const engine = s.steps.find((x) => x.id === "engine");
  assert.equal(engine.status, "failed");
  assert.match(engine.error, /network down/);
  assert.equal(engine.missing, "Engine missing");
  world.failEngine = false;
  s = await m.run({ consent: { engine: true } });
  assert.equal(s.ready, true);
});

test("concurrent runs share one in-flight run", async () => {
  const world = { mcp: false, engine: true, runs: { mcp: 0, engine: 0 } };
  const m = createSetupManager({ stateFile: tmp(), steps: fakeSteps(world) });
  await Promise.all([m.run({}), m.run({})]);
  assert.equal(world.runs.mcp, 1);
});

test("HTTP /api/setup/status and /api/setup/run expose readiness", async () => {
  const { startMotifServer } = await import("../server/motif-server.mjs");
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "motif-setup-api-"));
  const world = { mcp: false, engine: false, runs: { mcp: 0, engine: 0 } };
  const srv = await startMotifServer({ host: "127.0.0.1", port: 0, dataDir: dir, cleanInit: true, setupSteps: fakeSteps(world) });
  try {
    let s = await fetch(`${srv.url}/api/setup/status`).then((r) => r.json());
    assert.equal(s.ready, false);
    s = await fetch(`${srv.url}/api/setup/run`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({}) }).then((r) => r.json());
    assert.equal(s.steps.find((x) => x.id === "engine").status, "needs_consent");
    s = await fetch(`${srv.url}/api/setup/run`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ consent: { engine: true } }) }).then((r) => r.json());
    assert.equal(s.ready, true);
  } finally {
    await srv.close();
  }
});
