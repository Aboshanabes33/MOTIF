import type { MotifBrandIdentity } from './types.ts';
export interface StoredBrand {
    version: 1;
    name: string;
    identity: MotifBrandIdentity;
    logo?: string;
    logoFile?: string;
    updatedAt: string;
}
/** Invalid metadata is reported with its file path. It is never rewritten or deleted. */
export declare class BrandSchemaError extends Error {
    readonly file: string;
    name: string;
    constructor(file: string, message: string);
}
/** Pure migration: v0 had the same fields but no version marker. No disk writes. */
export declare function migrateBrand(value: unknown, file: string): Record<string, unknown>;
/** Runtime boundary for every value that will reach the renderer or sorting. */
export declare function parseStoredBrand(value: unknown, file: string): StoredBrand;
//# sourceMappingURL=brand-schema.d.ts.map