/**
 * Website-to-Brand suggestion: fetch one public page and read the identity it
 * already declares (theme colour, inline palette, web fonts). The suggestion
 * always lands in the Brand form for the user to review; nothing is created
 * automatically.
 *
 * @module @deepseek-ai/dsh-motif-core/website-analysis
 */
import type { MotifWebsiteSuggestion } from './types.ts';
/** Host integrations replaceable by tests. */
export interface WebsiteAnalysisInternals {
    /** Override the fetch implementation. */
    readonly fetch?: typeof fetch;
}
/** Parse and validate one user-entered website URL. */
export declare function parseWebsiteUrl(raw: string): URL;
/**
 * Analyze one public web page into a Brand identity suggestion.
 * @param raw - user-entered address.
 * @param internals - test seams.
 * @returns the suggested name and identity, plus the final page URL.
 * @throws {MotifBrandError} on an unusable address, unreachable page, or non-HTML answer.
 */
export declare function analyzeWebsite(raw: string, internals?: WebsiteAnalysisInternals): Promise<MotifWebsiteSuggestion>;
//# sourceMappingURL=website-analysis.d.ts.map