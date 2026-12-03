import { type MarketSortKeyDeclaration } from '@deepseek-ai/dsh-plugin-market-index';
import { type FetchLimits, type GitTransports } from './fetchers.ts';
import { type Display } from './metadata.ts';
import type { Source } from './sources.ts';
/** One generated version, in the field order of the format. */
export interface GeneratedVersion {
    readonly version: string;
    readonly publishTimestamp: number;
    readonly source: Readonly<Record<string, string>>;
    readonly engines?: {
        readonly dsh: string;
    };
}
/** One generated plugin, in the field order of the format. */
export interface GeneratedEntry extends Omit<Display, 'metadata'> {
    readonly name: string;
    /** Manifest keywords and optional statistics added after reading source caches. */
    readonly metadata?: {
        readonly keywords?: readonly string[];
        readonly sortKeys?: Readonly<Record<string, number>>;
    };
    readonly versions: readonly GeneratedVersion[];
}
/** Everything one run needs besides the network. */
export interface GenerateOptions {
    readonly sources: readonly Source[];
    readonly cacheDir: string;
    /** npm registry base URL ending in `/`. */
    readonly registry: string;
    /** Whether versions name `registry`; false for the public registry, which clients use by default. */
    readonly recordRegistry: boolean;
    /** Nonblank token used only for GitHub API metrics; absent disables GitHub star collection. */
    readonly githubToken?: string;
    readonly title: string;
    readonly description?: string;
    readonly inlineIconBytes: number;
    readonly limits: FetchLimits;
    readonly concurrency: number;
    readonly warn: (message: string) => void;
    /** Git transports allowed besides none; `['https', 'ssh']` when absent. Tests add `file` for local repositories. */
    readonly gitTransports?: GitTransports;
}
/** A finished run: the index document, the icon files it refers to, and the sources that could not be read. */
export interface GenerateResult {
    readonly index: {
        readonly format: 1;
        readonly title: string;
        readonly description?: string;
        readonly metadata?: {
            readonly sortKeys: Readonly<Record<string, MarketSortKeyDeclaration>>;
        };
        readonly plugins: readonly GeneratedEntry[];
    };
    /** Icon files by index-relative path; contents live under the cache. */
    readonly icons: ReadonlyMap<string, string>;
    readonly failures: readonly string[];
}
/**
 * Generate an index. A source that cannot be read keeps its last successful result, so a transient outage does not
 * drop plugins; it is still reported in `failures`.
 * @param options - sources, cache, and limits.
 * @returns the index document, the icon files it refers to, and the failed sources in list order.
 */
export declare function generate(options: GenerateOptions): Promise<GenerateResult>;
//# sourceMappingURL=generate.d.ts.map