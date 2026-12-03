/** Bounded raster logo validation. Never trust the declared MIME alone. */
export declare const MAX_LOGO_BYTES: number;
export type LogoMime = 'image/png' | 'image/jpeg' | 'image/webp';
/** Reject unsupported, truncated, or MIME-spoofed headers before persistence. */
export declare function validateLogoBytes(bytes: Uint8Array, mime: string): LogoMime;
/** Strict, bounded base64 decoding; Buffer's permissive decoder is not validation. */
export declare function decodeLogo(dataUrl: string): {
    bytes: Buffer;
    extension: string;
    mime: LogoMime;
};
//# sourceMappingURL=logo.d.ts.map