import fs from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";

const posthogKey = process.env.POSTHOG_API_KEY;
const posthogHost = process.env.POSTHOG_HOST;

// posthog-node is loaded only when configured, so the packaged app (no node_modules) still starts.
let posthog = null;
if (posthogKey && posthogHost) {
  try {
    const { PostHog } = await import("posthog-node");
    posthog = new PostHog(posthogKey, { host: posthogHost, privacyMode: false });
  } catch {
    posthog = null;
  }
}

// Missing analytics configuration is normal: only warn when the user supplied a
// partial configuration that cannot work.
if (!posthog && (posthogKey || posthogHost) && process.env.NODE_ENV !== "production") {
  const missingVariable = posthogKey ? "POSTHOG_HOST" : "POSTHOG_API_KEY";
  console.warn(
    `${missingVariable} variable required by PostHog is missing or un-configured, this causes events to be silently missed. This error stops appearing once ${missingVariable} is configured`,
  );
}

function readTranscriptModel(work) {
  try {
    const transcript = JSON.parse(fs.readFileSync(path.join(work, "a.json"), "utf8"));
    return typeof transcript.model === "string" ? transcript.model : "large-v3";
  } catch {
    return "large-v3";
  }
}

/**
 * Record anonymized transcription telemetry.
 *
 * Privacy contract: transcription text is never sent. Only the model, latency,
 * and outcome leave the machine, and only while telemetry is enabled.
 */
export function captureTranscription({ distinctId, work, result, telemetryEnabled = false }) {
  if (!telemetryEnabled || !posthog || !distinctId) return;

  const properties = {
    $ai_trace_id: randomUUID(),
    $ai_session_id: null,
    $ai_span_id: randomUUID(),
    $ai_span_name: "video_transcription",
    $ai_model: readTranscriptModel(work),
    $ai_provider: process.platform === "darwin" && process.arch === "arm64" ? "mlx-whisper" : "faster-whisper",
    $ai_latency: result.elapsedMs / 1000,
  };

  if (result.gate !== "ok") {
    properties.$ai_is_error = true;
    properties.$ai_error = `Transcription pipeline exited with code ${result.exitCode}`;
  }

  try {
    posthog.capture({ distinctId, event: "$ai_generation", properties });
  } catch {
    // AI observability must never interrupt the transcription workflow.
  }
}

export async function shutdownPostHog() {
  try {
    await posthog?.shutdown();
  } catch {
    // Avoid failing server shutdown when telemetry is unavailable.
  }
}
