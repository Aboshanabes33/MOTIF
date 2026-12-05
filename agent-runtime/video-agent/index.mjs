// MOTIF video agent: public entry. Original work, no third-party editing stack is used or shipped.
import path from "node:path";
import fs from "node:fs";
import { createDependencyManager } from "../dependency-manager/index.mjs";
import { loadStyles, WORKFLOWS, ASPECTS, normalizeJob, resolveStyle, CONTRACT_VERSION, ContractError } from "./contract.mjs";
import { planFromRequest } from "./planner.mjs";
import { executeJob, defaultOutputDir, probe, buildFilters, validateOutput, pickFont } from "./run.mjs";
import { brandPalette } from "./brand.mjs";

export { loadStyles, WORKFLOWS, ASPECTS, normalizeJob, resolveStyle, planFromRequest, executeJob, buildFilters, validateOutput, pickFont, brandPalette, ContractError, CONTRACT_VERSION };

export function catalog() {
  const styles = loadStyles();
  return {
    contract: CONTRACT_VERSION,
    workflows: Object.entries(WORKFLOWS).map(([id, w]) => ({ id, label: w.label, params: w.params })),
    aspects: Object.keys(ASPECTS),
    styles: Object.entries(styles).map(([id, s]) => ({ id, label: s.label, description: s.description, params: s.params })),
  };
}

export function listOutputs(dir = defaultOutputDir()) {
  try {
    return fs.readdirSync(dir).filter((n) => n.endsWith(".mp4")).map((n) => {
      const st = fs.statSync(path.join(dir, n));
      return { name: n, path: path.join(dir, n), bytes: st.size, modified: st.mtime.toISOString() };
    }).sort((a, b) => b.modified.localeCompare(a.modified)).slice(0, 50);
  } catch { return []; }
}

/** Status for the UI and MCP: tools ready?, output folder, recent results. */
export async function agentStatus(deps = createDependencyManager()) {
  const tools = await deps.status("video-agent");
  return { ready: tools.ready, tools, outDir: defaultOutputDir(), outputs: listOutputs() };
}

/** Run a job end to end: make sure ffmpeg exists (via the Dependency Manager), then execute. */
export async function runAgentJob(job, { deps = createDependencyManager(), onProgress, outDir } = {}) {
  return deps.run(
    "video-agent",
    ({ env }) => executeJob(job, { tools: { ffmpeg: "ffmpeg", ffprobe: "ffprobe", env }, outDir, onProgress }),
    { onProgress },
  );
}
