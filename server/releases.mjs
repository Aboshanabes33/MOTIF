/**
 * MOTIF Release Catalog + Local Built Windows Artifacts + GitHub Releases live sync.
 */

import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, "..");

const GITHUB_REPO = "Aboshanabes33/MOTIF";
const CACHE_TTL_MS = 5 * 60 * 1000;

let cachedGithubReleases = null;
let cachedAt = 0;

export const CURRENT_RELEASE = {
  version: "0.1.0",
  tag: "v0.1.0",
  name: "MOTIF 0.1.0 — Desktop App & MCP Agent Hub",
  publishedAt: "2026-11-28T13:56:33Z",
  channel: "stable",
  prerelease: false,
  platform: "macOS (Apple Silicon + Intel) & Windows 10 / 11 (x64)",
  electronVersion: "35.2.0",
  reactVersion: "19.1.0",
  mcpProtocol: "2025-03-26",
  releaseUrl: `https://github.com/${GITHUB_REPO}/releases`,
  highlights: [
    "Complete React 19 + TypeScript desktop rebuild faithful to the MOTIF Liquid Glass Design Spec",
    "Built-in Model Context Protocol (MCP) server with 22 tools, 18 resources & 4 prompts for Claude, Cursor, and Codex — including the video-edit agent stack, installed into your agent with one click",
    "AI agents can inspect and edit saved Brands (colors, logo, audience, tone of voice, channels, notes), Projects, Footage, and Voice Notes in real time",
    "Ready-to-download builds for macOS Apple Silicon (arm64), macOS Intel (x64), and Windows 10/11 (x64)",
    "Full Arabic (RTL) and English (LTR) interface, with beginner-friendly setup and MCP connection guidance",
    "Beginner-friendly installation guidance for both platforms and one-click MCP setup for AI agents",
  ],
  highlightsAr: [
    "إعادة بناء كاملة لتطبيق MOTIF باستخدام React 19 وTypeScript وفق تصميم Liquid Glass",
    "خادم MCP مدمج لربط Claude وCodex ووكلاء الذكاء الاصطناعي بالتطبيق مباشرة",
    "تمكين الوكيل الذكي من رؤية وتعديل البراندات (الألوان، الشعار، الجمهور، نبرة الصوت، القنوات) والمشاريع والملاحظات الصوتية لحظياً",
    "نسخ جاهزة لنظام macOS بمعالجات Apple Silicon وIntel، ونسخة Windows 10/11 بمعالج x64",
    "دعم كامل للغتين العربية (RTL) والإنجليزية (LTR) مع اختصارات لوحة المفاتيح",
    "إرشادات مبسطة للتثبيت والتعامل مع تحذيرات macOS وWindows وربط MCP",
  ],
  artifacts: [
    {
      id: "mac-arm64",
      label: "macOS · Apple Silicon",
      labelAr: "ماك · Apple Silicon (M1 وما بعده)",
      fileName: "MOTIF-0.1.0-mac-arm64.zip",
      arch: "arm64",
      kind: "archive",
      recommended: true,
      directDownload: true,
      ready: true,
      url: `https://github.com/${GITHUB_REPO}/releases/download/v0.1.0-mac/MOTIF-0.1.0-mac-arm64.zip`,
      size: 186685148,
      sha256: "617f77218a2349f475a777a22a0249d759f17dc35722a78e1b4e7673f492202e",
      note: "For Apple Silicon Macs: M1, M2, M3, M4 and later.",
      noteAr: "لأجهزة Mac بمعالج Apple Silicon مثل M1 وM2 وM3 وM4 وما بعدها.",
    },
    {
      id: "mac-x64",
      label: "macOS · Intel",
      labelAr: "ماك · Intel",
      fileName: "MOTIF-0.1.0-mac-x64.zip",
      arch: "x64",
      kind: "archive",
      recommended: false,
      directDownload: true,
      ready: true,
      url: `https://github.com/${GITHUB_REPO}/releases/download/v0.1.0-mac/MOTIF-0.1.0-mac-x64.zip`,
      size: 191084753,
      sha256: "1f8fe2ecd086185f025fc6e0512f85c85c89e1b536939b8aacb7d3763d2e2c5d",
      note: "For Intel-based Macs.",
      noteAr: "لأجهزة Mac بمعالج Intel.",
    },
    {
      id: "win-x64",
      label: "Windows 10 / 11",
      labelAr: "ويندوز 10 / 11",
      fileName: "MOTIF-Setup-0.1.0-x64.exe",
      arch: "x64",
      kind: "installer",
      recommended: true,
      directDownload: true,
      ready: true,
      url: `https://github.com/${GITHUB_REPO}/releases/download/v0.1.0/MOTIF-Setup-0.1.0-x64.exe`,
      size: 143705167,
      sha256: "8a68e66cc903ba2424ec5ff96ebb1ffad637fbb578277480907ab564d757e68b",
      note: "For 64-bit Windows 10 and Windows 11. Run the installer and follow the setup wizard.",
      noteAr: "لأجهزة Windows 10 وWindows 11 بمعالج 64-bit. شغّل المثبّت واتبع خطوات التثبيت.",
    },
  ],
  requirements: {
    os: "macOS (Apple Silicon or Intel) and Windows 10/11 (64-bit)",
    cpu: "4-core x64 processor or newer",
    ram: "8 GB RAM minimum (16 GB recommended for 4K video)",
    disk: "200 MB free space for app (+ project media storage)",
    mcp: "MOTIF includes an MCP hub to connect compatible AI agents",
  },
};

export const FALLBACK_GITHUB_RELEASES = [
  {
    id: "motif-0.1.0",
    tag: "MOTIF 0.1.0",
    name: "MOTIF 0.1.0 — Windows and macOS",
    publishedAt: "2026-11-28T00:00:00Z",
    prerelease: false,
    url: `https://github.com/${GITHUB_REPO}/releases`,
    summary: "Desktop release for Windows 10/11 x64 and macOS Apple Silicon or Intel, with built-in MCP integration.",
    assets: [
      { name: "MOTIF-0.1.0-mac-arm64.zip", size: 186685148, downloadCount: 3, downloadUrl: `https://github.com/${GITHUB_REPO}/releases/download/v0.1.0-mac/MOTIF-0.1.0-mac-arm64.zip` },
      { name: "MOTIF-0.1.0-mac-x64.zip", size: 191084753, downloadCount: 3, downloadUrl: `https://github.com/${GITHUB_REPO}/releases/download/v0.1.0-mac/MOTIF-0.1.0-mac-x64.zip` },
      { name: "MOTIF-Setup-0.1.0-x64.exe", size: 143705167, downloadCount: 6, downloadUrl: `https://github.com/${GITHUB_REPO}/releases/download/v0.1.0/MOTIF-Setup-0.1.0-x64.exe` },
    ],
    sha256: "",
  },
];

function extractSha256(body) {
  if (typeof body !== "string") return "";
  const m = /SHA[- ]?256[:\s`]*([0-9a-f]{64})/i.exec(body);
  return m ? m[1].toLowerCase() : "";
}

function readLocalChecksumMap(releaseDir) {
  const map = new Map();
  const sumsPath = path.join(releaseDir, "SHA256SUMS.txt");
  if (fs.existsSync(sumsPath)) {
    try {
      const lines = fs.readFileSync(sumsPath, "utf8").split(/\r?\n/);
      for (const line of lines) {
        const m = /^([0-9a-f]{64})\s+(.+)$/i.exec(line.trim());
        if (m) map.set(m[2].trim(), m[1].toLowerCase());
      }
    } catch {
      // ignore
    }
  }
  return map;
}

function enrichCurrentReleaseWithLocalBuilds(releaseDir) {
  const checksumMap = readLocalChecksumMap(releaseDir);
  const artifacts = CURRENT_RELEASE.artifacts.map((art) => {
    const localPath = path.join(releaseDir, art.fileName);
    if (fs.existsSync(localPath)) {
      const stat = fs.statSync(localPath);
      if (stat.isFile()) {
        let sha256 = checksumMap.get(art.fileName) || "";
        if (!sha256) {
          sha256 = crypto.createHash("sha256").update(fs.readFileSync(localPath)).digest("hex");
        }
        return {
          ...art,
          url: `/downloads/${encodeURIComponent(art.fileName)}`,
          directDownload: true,
          ready: true,
          size: stat.size,
          sha256,
        };
      }
    }
    return { ...art };
  });

  const hasLocalSums = fs.existsSync(path.join(releaseDir, "SHA256SUMS.txt"));
  return {
    ...CURRENT_RELEASE,
    artifacts,
    checksumsUrl: hasLocalSums ? "/downloads/SHA256SUMS.txt" : undefined,
  };
}

export async function fetchReleasesPayload(opts = {}) {
  const releaseDir = opts.releaseDir || path.join(REPO_ROOT, "release");
  const current = enrichCurrentReleaseWithLocalBuilds(releaseDir);

  const now = Date.now();
  if (cachedGithubReleases && now - cachedAt < CACHE_TTL_MS) {
    return {
      repo: GITHUB_REPO,
      current,
      githubReleases: cachedGithubReleases,
      syncedFromGithub: true,
    };
  }

  try {
    const res = await fetch(`https://api.github.com/repos/${GITHUB_REPO}/releases?per_page=10`, {
      headers: {
        accept: "application/vnd.github+json",
        "user-agent": "MOTIF-Desktop/2.0.0",
      },
      signal: AbortSignal.timeout(4500),
    });
    if (res.ok) {
      const list = await res.json();
      if (Array.isArray(list)) {
        cachedGithubReleases = list.map((rel) => ({
          id: String(rel.id || rel.tag_name),
          tag: String(rel.tag_name || ""),
          name: String(rel.name || rel.tag_name || ""),
          publishedAt: String(rel.published_at || rel.created_at || ""),
          prerelease: Boolean(rel.prerelease),
          url: String(rel.html_url || `https://github.com/${GITHUB_REPO}/releases`),
          summary: String(rel.body || "")
            .split(/\r?\n/)
            .filter((l) => l.trim() && !l.startsWith("#"))
            .slice(0, 2)
            .join(" ")
            .slice(0, 280),
          sha256: extractSha256(rel.body),
          assets: Array.isArray(rel.assets)
            ? rel.assets.map((a) => ({
                name: String(a.name || ""),
                size: Number(a.size || 0),
                downloadCount: Number(a.download_count || 0),
                downloadUrl: String(a.browser_download_url || ""),
              }))
            : [],
        }));
        cachedAt = now;
        return {
          repo: GITHUB_REPO,
          current,
          githubReleases: cachedGithubReleases,
          syncedFromGithub: true,
        };
      }
    }
  } catch {
    // offline or rate limited -> fallback cleanly
  }

  return {
    repo: GITHUB_REPO,
    current,
    githubReleases: FALLBACK_GITHUB_RELEASES,
    syncedFromGithub: false,
  };
}

// ---- Update check (issue #185) -------------------------------------------------

/** "v0.1.1", "0.1.1", "v0.1.0-mac" -> [0,1,1]. Returns null when it is not a version. */
export function parseVersion(text) {
  const m = /^v?(\d+)\.(\d+)\.(\d+)(?:[-+].*)?$/i.exec(String(text || "").trim());
  return m ? [Number(m[1]), Number(m[2]), Number(m[3])] : null;
}

export function compareVersions(a, b) {
  const pa = parseVersion(a);
  const pb = parseVersion(b);
  if (!pa || !pb) return 0;
  for (let i = 0; i < 3; i++) if (pa[i] !== pb[i]) return pa[i] > pb[i] ? 1 : -1;
  return 0;
}

/** The installer asset that belongs to this OS and CPU. Never returns a portable or other-arch file. */
export function pickAssetForPlatform(assets, { version, platform, arch }) {
  const names = (assets || []).filter((a) => a?.name && a?.downloadUrl);
  let wanted = null;
  if (platform === "win32") wanted = `MOTIF-Setup-${version}-x64.exe`;
  else if (platform === "darwin") wanted = `MOTIF-${version}-mac-${arch === "arm64" ? "arm64" : "x64"}.zip`;
  return wanted ? names.find((a) => a.name === wanted) || null : null;
}

/**
 * Newest stable version across all releases (the macOS zips live on a separate
 * "-mac" release, so assets are gathered from every release of the same version).
 */
export function pickUpdate(releases, { version, platform = process.platform, arch = process.arch } = {}) {
  const stable = (releases || []).filter((r) => !r.prerelease && parseVersion(r.tag));
  let latest = version;
  for (const r of stable) {
    const v = r.tag.replace(/^v/i, "").replace(/[-+].*$/, "");
    if (compareVersions(v, latest) > 0) latest = v;
  }
  const sameVersion = stable.filter((r) => compareVersions(r.tag, latest) === 0 || r.tag.replace(/^v/i, "").replace(/[-+].*$/, "") === latest);
  const asset = pickAssetForPlatform(sameVersion.flatMap((r) => r.assets || []), { version: latest, platform, arch });
  const release = sameVersion[0];
  return {
    updateAvailable: compareVersions(latest, version) > 0,
    currentVersion: version,
    latestVersion: latest,
    releaseUrl: release?.url || "",
    downloadUrl: asset?.downloadUrl || "",
    assetName: asset?.name || "",
    // When no matching file is attached yet the UI must send people to the release page, not a guessed link.
    hasInstallerForThisPlatform: Boolean(asset),
  };
}
