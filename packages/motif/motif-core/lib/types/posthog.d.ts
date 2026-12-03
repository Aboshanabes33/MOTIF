/** Host-only PostHog SDK adapter. No renderer SDK or automatic collection. */
import { type PostHogOptions } from 'posthog-node';
import { MotifAnalytics, type AnalyticsSink } from './product-analytics.ts';
/** One explicitly opted-in Host instance; a verified identity must still be supplied internally. */
export declare function createHostAnalytics(env: Readonly<Record<string, string | undefined>>, create?: (key: string, options: PostHogOptions) => AnalyticsSink): {
    analytics: MotifAnalytics;
    close(): Promise<void>;
};
//# sourceMappingURL=posthog.d.ts.map