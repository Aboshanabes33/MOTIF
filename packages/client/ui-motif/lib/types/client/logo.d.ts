/** Bounded raster logo validation. Never trust the declared MIME alone. */
export declare const MAX_LOGO_BYTES: number;
export type LogoMime = 'image/png' | 'image/jpeg' | 'image/webp';
/** Reject unsupported, truncated, or MIME-spoofed headers before persistence. */
export declare function validateLogoBytes(bytes: Uint8Array, mime: string): LogoMime;
//# sourceMappingURL=logo.d.ts.map