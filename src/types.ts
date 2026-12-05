export type Lang = "en" | "ar";

export type NavView = "today" | "brands" | "voice" | "search" | "mcp" | "releases" | "agent";

export type TodaySegment = "all" | "videos" | "footage";

export type MotionStyle = "calm" | "fast" | "cinematic" | "playful";

export interface Brand {
  id: string;
  name: string;
  tagline: string;
  logo: string;
  colors: string[];
  audience: string;
  voice: string;
  channels: string;
  notes: string;
  motionStyle?: MotionStyle | "";
  createdAt?: string;
  updatedAt?: string;
}

export type ProjectStatus =
  | "preparing"
  | "editing"
  | "rendering"
  | "exported"
  | "approved"
  | "slim";

export interface Project {
  id: string;
  folder: string;
  name: string;
  brandId: string;
  status: ProjectStatus;
  progress: number;
  aspect: "9:16" | "16:9" | "1:1";
  durationSec: number;
  resolution: string;
  fps: number;
  accentFrom: string;
  accentTo: string;
  summary: string;
  notes: string;
  diskBacked?: boolean;
  createdAt: string;
  updatedAt: string;
  aiEdit?: {
    engine: "remotion" | "hyperframes";
    agentSummary: string;
    stats: { cuts: number; scenes: number; captions: number; motionGraphics: number };
    actions: Array<{ at: number; title: string; detail: string }>;
    scenes: Array<{ id: string; title: string; start: number; duration: number; motion: string }>;
    captions: string[];
  };
}

export interface FootageItem {
  id: string;
  name: string;
  kind: "video" | "audio" | "image";
  durationSec: number;
  resolution: string;
  fps: number;
  colorProfile: string;
  sizeMB: number;
  filePath?: string;
  brandId: string;
  projectId: string;
  tags: string[];
  createdAt: string;
}

export interface VoiceNote {
  id: string;
  title: string;
  transcript: string;
  durationSec: number;
  brandId: string;
  projectId: string;
  hasAudio: boolean;
  audioFile: string;
  mimeType: string;
  createdAt: string;
}

export interface ActivityEvent {
  id: string;
  source: "studio" | "mcp" | "user" | string;
  type: string;
  title: string;
  detail?: string;
  timestamp: string;
}

export interface WorkspacePrefs {
  projectsRoot?: string;
  lang?: Lang;
  onboardingCompleted?: boolean;
  onboardingStep?: number;
  onboardingPhase?: "pre" | "auth" | "post";
  onboardingAnswers?: unknown;
  telemetryEnabled?: boolean;
  selectedAgent?: string;
  brands: Brand[];
  [key: string]: unknown;
}

export interface WorkspaceSnapshot {
  prefs: WorkspacePrefs;
  brands: Brand[];
  projects: Project[];
  footage: FootageItem[];
  voiceNotes: VoiceNote[];
  activity: ActivityEvent[];
}

export interface AppInfo {
  app: string;
  version: string;
  runtime: "electron" | "web" | string;
  platform: string;
  arch: string;
  dataDir: string;
  prefsFile: string;
  projectsDir: string;
  mcp: {
    ready: boolean;
    serverName: string;
    version: string;
    toolCount: number;
    resourceCount: number;
    promptCount: number;
    lastEventAt: string | null;
    connectedClients: number;
  };
}

export interface McpToolDef {
  name: string;
  description: string;
  inputSchema: {
    type: string;
    properties?: Record<string, { type?: string; description?: string; enum?: string[] }>;
    required?: string[];
  };
}

export interface McpResourceDef {
  uri: string;
  name: string;
  description: string;
  mimeType: string;
}

export interface McpPromptDef {
  name: string;
  description: string;
  arguments?: Array<{ name: string; description: string; required?: boolean }>;
}

export interface McpClientTarget {
  id: string;
  label: string;
  kind: "json" | "toml";
  configPath: string;
  key: string;
  installed: boolean;
  configured: boolean;
  upToDate: boolean;
}

export interface McpVerifyResult {
  ok: boolean;
  serverInfo?: { name: string };
  toolCount?: number;
  hasStack?: boolean;
  elapsedMs?: number;
  error?: string;
}

export interface McpInstallResult {
  ok: boolean;
  client: string;
  label: string;
  configPath: string;
  backup: string | null;
  alreadyConnected?: boolean;
  removed?: boolean;
  restartRequired?: boolean;
  verify?: McpVerifyResult;
  clients: McpClientTarget[];
}

export interface McpStatusPayload {
  server: { name: string; version: string };
  protocolVersion: string;
  transport: string;
  lastEventAt: string | null;
  connectedClients: number;
  tools: McpToolDef[];
  resources: McpResourceDef[];
  prompts: McpPromptDef[];
  configs: {
    scriptPath: string;
    command: string;
    args: string[];
    claudeDesktop: Record<string, unknown>;
    claudeCode: Record<string, unknown>;
    cursor: Record<string, unknown>;
    codexToml: string;
  };
  clients?: McpClientTarget[];
}

export interface ReleaseArtifact {
  id: string;
  label: string;
  labelAr: string;
  fileName: string;
  arch: string;
  kind: "installer" | "portable" | "archive";
  recommended: boolean;
  url: string;
  note: string;
  noteAr?: string;
  size?: number;
  sha256?: string;
  ready?: boolean;
  directDownload?: boolean;
}

export interface CurrentRelease {
  version: string;
  tag: string;
  name: string;
  publishedAt: string;
  channel: string;
  prerelease: boolean;
  platform: string;
  electronVersion: string;
  reactVersion: string;
  mcpProtocol: string;
  releaseUrl: string;
  checksumsUrl?: string;
  highlights: string[];
  highlightsAr: string[];
  artifacts: ReleaseArtifact[];
  requirements: {
    os: string;
    cpu: string;
    ram: string;
    disk: string;
    mcp: string;
  };
}

export interface GithubReleaseAsset {
  name: string;
  size: number;
  downloadCount?: number;
  downloadUrl: string;
}

export interface GithubReleaseItem {
  id: string;
  tag: string;
  name: string;
  publishedAt: string;
  prerelease: boolean;
  url: string;
  summary: string;
  sha256: string;
  assets: GithubReleaseAsset[];
}

export interface ReleasesPayload {
  repo: string;
  current: CurrentRelease;
  githubReleases: GithubReleaseItem[];
  syncedFromGithub: boolean;
}

/* ── MOTIF video agent ── */

export interface VideoStyleParam {
  default: number | string | boolean;
  min?: number;
  max?: number;
  unit?: string;
  options?: string[];
}

export interface VideoCatalog {
  contract: number;
  workflows: { id: string; label: string; params: string[] }[];
  aspects: string[];
  styles: { id: string; label: string; description: string; params: Record<string, VideoStyleParam> }[];
}

export interface VideoAgentStatus {
  ready: boolean;
  tools: { ready: boolean; lastError?: { code: string; message: string } | null };
  outDir: string;
  outputs: { name: string; path: string; bytes: number; modified: string }[];
}

export interface VideoJobPlan {
  ok: boolean;
  understood?: string[];
  notes?: string[];
  job?: { input: string; steps: { workflow: string; [k: string]: unknown }[]; style: string };
}

export interface VideoRunOutcome {
  ok: boolean;
  stage?: string;
  error?: { code?: string; message: string } | string;
  result?: {
    ok: boolean;
    output: string;
    checks: { id: string; ok: boolean; detail: string }[];
    warnings: string[];
    duration: number;
    width: number;
    height: number;
  };
  understood?: string[];
  notes?: string[];
}

export type SelectedItem =
  | { kind: "project"; id: string }
  | { kind: "brand"; id: string }
  | { kind: "footage"; id: string }
  | { kind: "voice"; id: string }
  | null;

export interface MotifDesktopBridge {
  isElectron: boolean;
  platform: string;
  minimize: () => Promise<void>;
  maximize: () => Promise<boolean>;
  isMaximized: () => Promise<boolean>;
  close: () => Promise<void>;
  onMaximizeChange: (cb: (maximized: boolean) => void) => () => void;
  openExternal: (url: string) => Promise<void>;
  openCheckout: (url: string) => Promise<boolean>;
  closeCheckout: () => Promise<boolean>;
  onCheckoutClosed: (cb: (completed: boolean) => void) => () => void;
  getAppInfo: () => Promise<{ version: string; mcpPath: string; dataDir: string; platform: string }>;
}

declare global {
  interface Window {
    motifDesktop?: MotifDesktopBridge;
  }
}
