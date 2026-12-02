import posthog from "posthog-js/dist/module.full.no-external";

// Analytics is optional: the app must start in development and in packaged
// builds even when no PostHog project is configured. Initialization happens in
// telemetry.tsx only after the user's telemetry preference is known.
export const posthogKey = import.meta.env.VITE_POSTHOG_KEY as string | undefined;
export const posthogHost = import.meta.env.VITE_POSTHOG_HOST as string | undefined;

export const isPostHogConfigured = Boolean(posthogKey && posthogHost);

export default posthog;
