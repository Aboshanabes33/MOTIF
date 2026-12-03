import { type FetchLimits } from './fetchers.ts';
import type { GeneratedEntry } from './generate.ts';
/** Declarations for the standardized metric definitions. */
export declare const METRIC_DECLARATIONS: {
    github_stars: {
        title: {
            en: string;
            zh: string;
        };
        order: "desc";
    };
    npm_weekly_downloads: {
        title: {
            en: string;
            zh: string;
        };
        order: "desc";
    };
};
/**
 * Create a per-run reader that shares requests for the same repository or package.
 * @param limits - deadline for each metric request.
 * @param registry - the registry used to discover npm packages; only public npm supplies downloads.
 * @param warn - reports unavailable metrics without failing package discovery.
 * @param githubToken - nonblank GitHub API token; absent skips GitHub star requests.
 * @returns an entry reader; failed or invalid counts are omitted, including on repeated runs.
 */
export declare function metricReader(limits: FetchLimits, registry: string, warn: (message: string) => void, githubToken?: string): (entry: GeneratedEntry) => Promise<GeneratedEntry>;
//# sourceMappingURL=metrics.d.ts.map