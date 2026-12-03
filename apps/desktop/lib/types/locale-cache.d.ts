import { type DesktopLocale } from './locale.ts';
/**
 * Read the last confirmed language without requiring Host settings.
 * @param userData - Electron userData directory.
 * @returns Cached language, or undefined when missing, invalid or unreadable.
 */
export declare function readDesktopLocaleCache(userData: string): DesktopLocale['id'] | undefined;
/**
 * Remember a confirmed language; write failure leaves the active language unchanged.
 * @param userData - Electron userData directory.
 * @param locale - Language confirmed by Host settings or the owned renderer.
 */
export declare function writeDesktopLocaleCache(userData: string, locale: DesktopLocale['id']): void;
//# sourceMappingURL=locale-cache.d.ts.map