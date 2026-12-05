import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { defaultHome, platformKey, readJson, writeJsonAtomic } from "./util.mjs";
import { detect, managedBin } from "./detect.mjs";
import { resolvePlan, resolveArtifact } from "./resolve.mjs";
import { installArtifact, defaultDownload, defaultExtract } from "./install.mjs";
import { verifyDependency, verifyOrThrow } from "./verify.mjs";
import { DepError, MESSAGES, classify } from "./errors.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
export { DepError, defaultHome, platformKey };

export function loadCatalog(file = path.join(HERE, "catalog.json")) {
  const c = JSON.parse(fs.readFileSync(file, "utf8"));
  for (const [id, d] of Object.entries(c.dependencies)) d.id = id;
  return c;
}

export function loadCapability(id, dir = path.join(HERE, "capabilities")) {
  const file = path.join(dir, `${id}.json`);
  if (!/^[a-z0-9-]+$/.test(id) || !fs.existsSync(file)) throw new DepError("UNSUPPORTED", `Unknown capability "${id}".`);
  return JSON.parse(fs.readFileSync(file, "utf8"));
}

/**
 * The MOTIF Dependency Manager. A capability declares what it needs; this prepares it:
 * detect, resolve, install (user-scoped, pinned, checksummed), verify (real test run), resume the task, recover.
 * It never runs sudo or admin commands and never touches system-wide installs.
 */
export function createDependencyManager(opts = {}) {
  const platform = opts.platform || process.platform;
  const arch = opts.arch || process.arch;
  const env = opts.env || process.env;
  const home = opts.home || defaultHome(env, platform);
  const catalog = opts.catalog || loadCatalog();
  const getCapability = opts.getCapability || ((id) => loadCapability(id));
  const download = opts.download || defaultDownload;
  const extract = opts.extract || ((a, d, k) => defaultExtract(a, d, k, platform));
  const stateFile = path.join(home, "state.json");
  const inflight = new Map();

  const readState = () => readJson(stateFile, { schema: 1, deps: {}, lastError: null });
  const saveState = (patch) => writeJsonAtomic(stateFile, { ...readState(), ...patch });

  function envFor(extraPath = []) {
    const sep = platform === "win32" ? ";" : ":";
    const bins = [...new Set(extraPath)];
    return { ...env, PATH: [...bins, env.PATH || ""].filter(Boolean).join(sep) };
  }

  async function inspect(capabilityId) {
    const capability = getCapability(capabilityId);
    const detected = {};
    for (const d of capability.dependencies) {
      const cat = catalog.dependencies[d.id];
      if (cat) detected[d.id] = await detect({ home, dep: { id: d.id, provides: d.needs || cat.provides }, platform, arch, env: opts.detectEnv || env, exists: opts.exists });
    }
    const plan = resolvePlan({ capability, catalog, detected, platformKeyValue: platformKey(platform, arch) });
    return { capability, detected, plan };
  }

  /** Read-only snapshot for the UI. Starts nothing. */
  async function status(capabilityId) {
    const { capability, plan } = await inspect(capabilityId);
    const missing = plan.filter((p) => p.status !== "ready" && p.required);
    return {
      capability: capability.id,
      ready: missing.length === 0,
      platform: platformKey(platform, arch),
      deps: plan.map((p) => ({ id: p.id, status: p.status, required: p.required, versions: p.versions, reason: p.reason, note: p.artifact?.note })),
      lastError: readState().lastError,
    };
  }

  async function installOne(p, onProgress) {
    const art = p.artifact;
    saveState({ deps: { ...readState().deps, [p.id]: { status: "installing", version: art.version, startedAt: Date.now() } } });
    const paths = Object.fromEntries(p.provides.map((n) => [n, managedBin(home, p.id, n, platform)]));
    try {
      await installArtifact({
        home, depId: p.id, artifact: art, platform, download, extract,
        onStep: (s) => onProgress?.({ dep: p.id, label: p.label, ...s }),
      });
      onProgress?.({ dep: p.id, label: p.label, step: "verify" });
      verifyOrThrow(await verifyDependency(p.id, { paths, env: envFor([path.dirname(Object.values(paths)[0])]) }));
    } catch (err) {
      // A copy that failed its test run must not be mistaken for a working install next time.
      for (const f of Object.values(paths)) { try { fs.rmSync(f, { force: true }); } catch { /* ignore */ } }
      throw err;
    }
    saveState({ deps: { ...readState().deps, [p.id]: { status: "ready", version: art.version, verifiedAt: Date.now() } }, lastError: null });
  }

  /**
   * Make a capability ready. Idempotent and safe to call again after a failure or interruption.
   * Resolves { ok, ready, error? } with a message written for non-technical users; never throws for expected failures.
   */
  function ensure(capabilityId, { onProgress } = {}) {
    if (inflight.has(capabilityId)) return inflight.get(capabilityId);
    const job = (async () => {
      try {
        const first = await inspect(capabilityId);
        for (const p of first.plan) {
          if (p.status === "ready") {
            // Found tools still get a real test run; one that fails is replaced when a pinned build exists.
            const tools = first.detected[p.id].tools;
            const paths = Object.fromEntries(Object.entries(tools).map(([n, t]) => [n, t.path]));
            const ok = await verifyDependency(p.id, { paths, env });
            if (ok.ok) continue;
            const art = resolveArtifact(catalog.dependencies[p.id], platformKey(platform, arch));
            if (!art) throw new DepError("VERIFY", MESSAGES.VERIFY, ok.detail || "");
            await installOne({ ...p, artifact: art, label: catalog.dependencies[p.id].label, provides: catalog.dependencies[p.id].provides }, onProgress);
            continue;
          }
          if (p.status === "unsupported") {
            if (!p.required) continue;
            throw new DepError("UNSUPPORTED", MESSAGES.UNSUPPORTED, p.reason || "");
          }
          await installOne(p, onProgress);
        }
        const after = await inspect(capabilityId);
        const still = after.plan.filter((p) => p.required && p.status !== "ready");
        if (still.length) throw new DepError("VERIFY", MESSAGES.VERIFY, `still missing: ${still.map((s) => s.id).join(", ")}`);
        const bins = after.plan.flatMap((p) => Object.values(after.detected[p.id]?.tools || {}).map((t) => (t.path && path.isAbsolute(t.path) ? path.dirname(t.path) : null)).filter(Boolean));
        return { ok: true, ready: true, env: envFor(bins) };
      } catch (err) {
        const e = classify(err);
        try { saveState({ lastError: { code: e.code, message: e.message, at: Date.now() } }); } catch { /* state is best effort */ }
        return { ok: false, ready: false, error: { code: e.code, message: e.message } };
      } finally {
        inflight.delete(capabilityId);
      }
    })();
    inflight.set(capabilityId, job);
    return job;
  }

  /**
   * Prepare dependencies, then continue the user's task automatically.
   * The task receives an env whose PATH finds the managed tools.
   */
  async function run(capabilityId, task, { onProgress } = {}) {
    const prep = await ensure(capabilityId, { onProgress });
    if (!prep.ok) return { ok: false, stage: "setup", error: prep.error };
    onProgress?.({ step: "resume" });
    try {
      return { ok: true, stage: "task", result: await task({ env: prep.env }) };
    } catch (err) {
      return { ok: false, stage: "task", error: { code: err?.code || "TASK", message: String(err?.message || err) } };
    }
  }

  return { home, status, ensure, run, inspect, envFor, platformKey: platformKey(platform, arch) };
}
