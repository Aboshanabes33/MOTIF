import { satisfies } from "./util.mjs";

/** Pick the pinned artifact for this platform, following one alias level. */
export function resolveArtifact(catalogDep, key) {
  let art = catalogDep?.artifacts?.[key];
  if (art?.alias) {
    const target = catalogDep.artifacts[art.alias];
    art = target ? { ...target, note: art.note || target.note, resolvedFrom: art.alias } : null;
  }
  return art || null;
}

/**
 * Decide what each dependency needs. status: "ready" (installed and in range), "install" (a pinned artifact exists),
 * "unsupported" (no pinned artifact for this platform, so the user needs a manual step).
 */
export function resolvePlan({ capability, catalog, detected, platformKeyValue }) {
  return capability.dependencies.map((d) => {
    const cat = catalog.dependencies[d.id];
    if (!cat) return { id: d.id, required: d.required !== false, status: "unsupported", reason: "not declared in the catalog" };
    const tools = (d.needs || cat.provides).map((n) => detected[d.id]?.tools?.[n]);
    const ready = tools.every((t) => t && t.ok && satisfies(t.version, d.range));
    if (ready) return { id: d.id, required: d.required !== false, status: "ready", versions: Object.fromEntries((d.needs || cat.provides).map((n, i) => [n, tools[i].versionText])) };
    const art = resolveArtifact(cat, platformKeyValue);
    if (!art) return { id: d.id, required: d.required !== false, status: "unsupported", reason: `no pinned build for ${platformKeyValue}` };
    return { id: d.id, required: d.required !== false, status: "install", artifact: art, label: cat.label, provides: cat.provides };
  });
}
