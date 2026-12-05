import { useEffect, useState, type ReactNode } from "react";
import type { Lang } from "../types";
import { api } from "../api/client";
import { resolveFlow } from "./logic";
import { OnboardingFlow } from "./OnboardingFlow";

function savedLang(): Lang {
  try { return localStorage.getItem("motif.lang") === "ar" ? "ar" : "en"; } catch { return "en"; }
}

/**
 * Runs before sign-in (option B). New users first see the welcome and Brand screens on this computer.
 * Then the normal sign-in and plan screens (AuthGate) run, then the final "connect your assistant" screen inside the app.
 * Existing users and Brands skip straight through.
 */
export function OnboardingGate({ children }: { children: ReactNode }) {
  const [state, setState] = useState<{ ready: boolean; pre: boolean; step: number }>({ ready: false, pre: false, step: 0 });
  useEffect(() => {
    let alive = true;
    api.getPrefs().then((prefs) => {
      const flow = resolveFlow(prefs);
      if (alive) setState({ ready: true, pre: flow.show && flow.phase === "pre", step: flow.step });
    }).catch(() => { if (alive) setState({ ready: true, pre: false, step: 0 }); });
    return () => { alive = false; };
  }, []);
  if (!state.ready) return null;
  if (state.pre) return <OnboardingFlow phase="pre" initialStep={state.step} initialLang={savedLang()} onPhaseDone={() => setState({ ready: true, pre: false, step: 0 })} />;
  return <>{children}</>;
}
