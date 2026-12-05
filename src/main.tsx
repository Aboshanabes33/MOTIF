import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./styles/fonts.css";
import "./styles/motif.css";
import { App } from "./App";
import "./posthog";
import { TelemetryErrorBoundary } from "./telemetry";
import { AuthGate } from "./auth/AuthGate";
import { OnboardingGate } from "./onboarding/OnboardingGate";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <TelemetryErrorBoundary><OnboardingGate><AuthGate><App /></AuthGate></OnboardingGate></TelemetryErrorBoundary>
  </StrictMode>,
);
