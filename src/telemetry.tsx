import * as Sentry from "@sentry/react";
import type { ReactNode } from "react";
import posthog, { isPostHogConfigured, posthogHost, posthogKey } from "./posthog";

let enabled = false;
let active = false;
let posthogStarted = false;
let browserConfig: any = null;
let serverOnlyAnalytics = false;

// Link Sentry errors to the same anonymous PostHog person/session (random ids, no PII).
function linkSentry(ph: { get_distinct_id: () => string; get_session_id: () => string; onSessionId: (cb: (id: string) => void) => unknown }) {
  try {
    if (!browserConfig?.sentryDsn) return;
    Sentry.setUser({ id: ph.get_distinct_id() });
    Sentry.setTag("posthog_distinct_id", ph.get_distinct_id());
    Sentry.setTag("posthog_session_id", ph.get_session_id());
    ph.onSessionId((sessionId) => Sentry.setTag("posthog_session_id", sessionId));
  } catch { /* linking is best-effort */ }
}

export async function initializeClientTelemetry(telemetryEnabled: boolean) {
  enabled = telemetryEnabled;
  if (!telemetryEnabled) {
    if (posthogStarted) {
      posthog.opt_out_capturing();
    }
    if (active) {
      await Sentry.close(1000).catch(() => {});
      active = false;
    }
    return;
  }
  if (active) return;
  try {
    browserConfig ||= await fetch("/api/telemetry/config", { cache: "no-store" }).then((response) => response.json());
    if (browserConfig.sentryDsn) {
      Sentry.init({
        dsn: browserConfig.sentryDsn,
        tracesSampleRate: 0.05,
        // Console breadcrumbs and request bodies can contain user content, so drop them.
        beforeBreadcrumb: (breadcrumb) => (breadcrumb.category === "console" || breadcrumb.category === "ui.input" ? null : breadcrumb),
        beforeSend(event) {
          delete event.request?.data;
          delete event.request?.cookies;
          return event;
        },
      });
    }
    serverOnlyAnalytics = Boolean(browserConfig.posthogConfigured && !browserConfig.posthogPublicKey);
    const key = isPostHogConfigured ? posthogKey : browserConfig.posthogPublicKey;
    const host = isPostHogConfigured ? posthogHost : browserConfig.posthogHost;
    if (key && !posthogStarted) {
      posthog.init(key, {
        ...(host ? { api_host: host } : {}),
        defaults: "2026-08-30",
        persistence: "localStorage",
        capture_exceptions: {
          capture_unhandled_errors: true,
          capture_unhandled_rejections: true,
          capture_console_errors: false,
        },
        // Session replay is on, but every text and input is masked so names, answers and paths never leave the device.
        disable_session_recording: false,
        session_recording: { maskAllInputs: true, maskTextSelector: "*" },
        logs: {
          serviceName: "motif-desktop-renderer",
          environment: import.meta.env.MODE,
        },
      });
      posthogStarted = true;
    }
    if (posthogStarted) {
      posthog.opt_in_capturing();
      // Sentry events carry the same anonymous PostHog ids (no PII).
      linkSentry(posthog);
    }
    active = true;
  } catch { /* telemetry never affects app startup */ }
}

export function captureAppEvent(
  event: string,
  properties: Record<string, string | number | boolean | string[]> = {},
) {
  if (!enabled) return;
  if (active) { try { Sentry.addBreadcrumb({ category: "app.event", message: event, level: "info", data: properties }); } catch { /* best-effort */ } }
  if (serverOnlyAnalytics) {
    fetch("/api/telemetry/event", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ event, properties }) }).catch(() => {});
  } else if (posthogStarted) {
    posthog.capture(event, properties);
  }
}

export function reportAppError(error: unknown) {
  if (!enabled) return;
  const eventId = Sentry.captureException(error);
  captureAppEvent("app_error", { sentry_event_id: eventId });
}

export function TelemetryErrorBoundary({ children }: { children: ReactNode }) {
  return <Sentry.ErrorBoundary fallback={({ resetError }) => <main className="error-boundary"><h1>MOTIF</h1><p>Something went wrong while showing this view.</p><button onClick={resetError}>Try again</button></main>}>{children}</Sentry.ErrorBoundary>;
}
