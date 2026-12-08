import { ConvexHttpClient } from "convex/browser";
import { makeFunctionReference } from "convex/server";
import type {
  AppInfo,
  Brand,
  FootageItem,
  McpInstallResult,
  McpStatusPayload,
  Project,
  ReleasesPayload,
  VoiceNote,
  VideoAgentStatus,
  VideoCatalog,
  VideoJobPlan,
  VideoRunOutcome,
  WorkspacePrefs,
  WorkspaceSnapshot,
} from "../types";

type RemoteFill = { name: string; tagline: string; colors: string[]; logo: string; logoType: string; needsPng: boolean; notFound: string[]; sourceHost: string };
const remoteAutofillRef = makeFunctionReference<"action", { url: string }, { ok: true; result: RemoteFill } | { ok: false; reason: string }>("siteAutofill:autofill");
async function firecrawlAutofill(url: string): Promise<RemoteFill | null> {
  const convexUrl = import.meta.env.VITE_CONVEX_URL as string | undefined;
  if (!convexUrl) return null;
  try {
    const r = await new ConvexHttpClient(convexUrl).action(remoteAutofillRef, { url });
    return r.ok ? r.result : null;
  } catch { return null; }
}

async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    cache: "no-store",
    ...init,
    headers: {
      "content-type": "application/json",
      ...(init?.headers || {}),
    },
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(typeof body?.error === "string" ? body.error : `HTTP ${res.status}`);
  }
  return body as T;
}

export const api = {
  getInfo: () => requestJson<AppInfo>("/api/info"),
  getWorkspace: () => requestJson<WorkspaceSnapshot>("/api/workspace"),
  getPrefs: () => requestJson<WorkspacePrefs>("/api/prefs"),
  putPrefs: (prefs: Partial<WorkspacePrefs>) =>
    requestJson<WorkspacePrefs>("/api/prefs", {
      method: "PUT",
      body: JSON.stringify(prefs),
    }),

  createExampleBrand: () =>
    requestJson<{ ok: boolean; alreadyExisted: boolean; brand: Brand; brands: Brand[] }>(
      "/api/brands/example",
      { method: "POST" },
    ),
  createBrand: (brand: Partial<Brand>) =>
    requestJson<{ brand: Brand; brands: Brand[] }>("/api/brands", {
      method: "POST",
      body: JSON.stringify(brand),
    }),
  updateBrand: (id: string, patch: Partial<Brand>) =>
    requestJson<{ brand: Brand; brands: Brand[] }>(`/api/brands/${encodeURIComponent(id)}`, {
      method: "PUT",
      body: JSON.stringify(patch),
    }),
  deleteBrand: (id: string) =>
    requestJson<{ ok: boolean; brands: Brand[] }>(`/api/brands/${encodeURIComponent(id)}`, {
      method: "DELETE",
    }),

  createProject: (payload: Partial<Project>) =>
    requestJson<{ project: Project }>("/api/projects", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  updateProject: (id: string, patch: Partial<Project>) =>
    requestJson<{ project: Project }>(`/api/projects/${encodeURIComponent(id)}`, {
      method: "PATCH",
      body: JSON.stringify(patch),
    }),
  deleteProject: (id: string) =>
    requestJson<{ ok: boolean }>(`/api/projects/${encodeURIComponent(id)}`, {
      method: "DELETE",
    }),

  addFootage: (payload: Partial<FootageItem>) =>
    requestJson<{ footage: FootageItem }>("/api/footage", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  deleteFootage: (id: string) =>
    requestJson<{ ok: boolean }>(`/api/footage/${encodeURIComponent(id)}`, {
      method: "DELETE",
    }),

  createVoiceNote: (payload: {
    title?: string;
    transcript?: string;
    durationSec?: number;
    brandId?: string;
    projectId?: string;
    audioBase64?: string;
  }) =>
    requestJson<{ voiceNote: VoiceNote }>("/api/voice-notes", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  deleteVoiceNote: (id: string) =>
    requestJson<{ ok: boolean }>(`/api/voice-notes/${encodeURIComponent(id)}`, {
      method: "DELETE",
    }),

  getMcpStatus: () => requestJson<McpStatusPayload>("/api/mcp/status"),
  invokeMcpTool: (tool: string, args: Record<string, unknown> = {}) =>
    requestJson<{ ok: boolean; tool: string; elapsedMs: number; result: unknown }>("/api/mcp/invoke", {
      method: "POST",
      body: JSON.stringify({ tool, arguments: args }),
    }),
  autofillBrand: async (url: string) => {
    type Fill = { name: string; tagline: string; colors: string[]; logo: string; logoType: string; needsPng: boolean; notFound: string[]; sourceHost: string };
    // Try Firecrawl through Convex first (the key never leaves Convex). Any miss falls back to the local fetch.
    const remote = await firecrawlAutofill(url);
    if (remote) return remote;
    return requestJson<Fill>("/api/brands/autofill", { method: "POST", body: JSON.stringify({ url }) });
  },
  installMcpClient: (client: string) =>
    requestJson<McpInstallResult>("/api/mcp/install", {
      method: "POST",
      body: JSON.stringify({ client }),
    }),
  removeMcpClient: (client: string) =>
    requestJson<McpInstallResult>("/api/mcp/uninstall", {
      method: "POST",
      body: JSON.stringify({ client }),
    }),
  getMcpPrompt: (name: string, args: Record<string, unknown> = {}) =>
    requestJson<{
      description?: string;
      messages: Array<{ role: string; content: { type: string; text: string } }>;
    }>("/api/mcp/prompt", {
      method: "POST",
      body: JSON.stringify({ name, arguments: args }),
    }),
  readMcpResource: (uri: string) =>
    requestJson<{ ok: boolean; content: { uri: string; mimeType: string; text: string } }>(
      `/api/mcp/resource?uri=${encodeURIComponent(uri)}`,
    ),

  getReleases: () => requestJson<ReleasesPayload>("/api/releases"),
  checkUpdates: () => requestJson<{ updateAvailable: boolean; currentVersion: string; latestVersion: string; releaseUrl?: string }>("/api/updates/check"),
  getTelemetryConfig: () => requestJson<{ sentryConfigured: boolean; posthogConfigured: boolean; sentryDsn?: string; posthogPublicKey?: string; posthogHost?: string }>("/api/telemetry/config"),
  getDiagnostics: () => requestJson<Array<{ at: string; kind: string; message?: string }>>("/api/telemetry/diagnostics"),

  /* MOTIF video agent */
  getVideoStatus: () => requestJson<VideoAgentStatus>("/api/video/agent/status"),
  getVideoCatalog: () => requestJson<VideoCatalog>("/api/video/agent/catalog"),
  planVideo: (payload: { request: string; input: string; brandId?: string; style?: string }) =>
    requestJson<VideoJobPlan>("/api/video/agent/plan", { method: "POST", body: JSON.stringify(payload) }),
  runVideo: (payload: { request: string; input: string; brandId?: string; style?: string }) =>
    requestJson<VideoRunOutcome>("/api/video/agent/run", { method: "POST", body: JSON.stringify(payload) }),
};
