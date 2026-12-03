// First-run setup readiness (issue #182).
// A small, idempotent step runner. Each step has a cheap `check` (is it already
// done?) and a `run` (make it so). State is persisted so an interrupted run is
// detected and safely re-run, and a failed step reports exactly what is missing
// with a retry path. Nothing here installs unrelated agents or provider tools.
import fs from "node:fs";
import path from "node:path";

const STATE_VERSION = 1;

function readState(file) {
  try {
    const raw = JSON.parse(fs.readFileSync(file, "utf8"));
    return raw && raw.version === STATE_VERSION && raw.steps ? raw : { version: STATE_VERSION, steps: {} };
  } catch {
    return { version: STATE_VERSION, steps: {} };
  }
}

function writeState(file, state) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = `${file}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, `${JSON.stringify(state, null, 1)}\n`, "utf8");
  fs.renameSync(tmp, file);
}

const msg = (err) => String(err?.message || err);

/**
 * steps: [{ id, label, required?: true, needsConsent?: false, check(): {ok, detail?}, run(ctx): void }]
 * Step status: ready | needs_consent | failed | interrupted | pending | skipped
 */
export function createSetupManager({ stateFile, steps, now = () => Date.now() }) {
  let running = null;

  async function safeCheck(step) {
    try {
      const r = await step.check();
      return { ok: Boolean(r?.ok), detail: r?.detail || "" };
    } catch (err) {
      return { ok: false, detail: msg(err) };
    }
  }

  async function status() {
    const state = readState(stateFile);
    const out = [];
    for (const step of steps) {
      const saved = state.steps[step.id] || {};
      const check = await safeCheck(step);
      let st;
      if (check.ok) st = "ready";
      else if (saved.status === "running") st = "interrupted";
      else if (saved.status === "failed") st = "failed";
      else if (saved.status === "needs_consent") st = "needs_consent";
      else st = "pending";
      out.push({
        id: step.id,
        label: step.label,
        required: step.required !== false,
        needsConsent: Boolean(step.needsConsent),
        status: st,
        missing: check.ok ? "" : check.detail || step.label,
        error: st === "failed" ? saved.error || "" : "",
        updatedAt: saved.updatedAt || null,
      });
    }
    const ready = out.filter((s) => s.required).every((s) => s.status === "ready");
    return { ready, running: Boolean(running), steps: out };
  }

  async function runOnce({ consent = {} } = {}) {
    const state = readState(stateFile);
    for (const step of steps) {
      const pre = await safeCheck(step);
      if (pre.ok) {
        state.steps[step.id] = { status: "ready", updatedAt: now() };
        writeState(stateFile, state);
        continue; // already installed: never touch it
      }
      if (step.needsConsent && !consent[step.id]) {
        state.steps[step.id] = { status: "needs_consent", updatedAt: now() };
        writeState(stateFile, state);
        continue;
      }
      state.steps[step.id] = { status: "running", updatedAt: now() };
      writeState(stateFile, state);
      try {
        await step.run({ consent });
        const post = await safeCheck(step);
        if (!post.ok) throw new Error(post.detail || `${step.label} is still missing after setup`);
        state.steps[step.id] = { status: "ready", updatedAt: now() };
      } catch (err) {
        state.steps[step.id] = { status: "failed", error: msg(err), updatedAt: now() };
      }
      writeState(stateFile, state);
    }
    return status();
  }

  // One run at a time; concurrent callers share the in-flight run.
  function run(opts) {
    if (!running) running = runOnce(opts).finally(() => { running = null; });
    return running;
  }

  return { status, run };
}
