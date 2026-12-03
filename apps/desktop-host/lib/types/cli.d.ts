/** Public dsh commands using the immutable runtime carried by the Desktop installation. */
/**
 * Locate the archive containing a packaged runtime.
 * @param runtimeDir - Prepared or ASAR-contained runtime directory.
 * @returns Parent archive path, or undefined for a prepared directory.
 */
export declare function runtimeArchivePath(runtimeDir: string): string | undefined;
/**
 * Run the ordinary CLI with Desktop's bundled package manager and reserved-profile plugin access.
 * @param supportDir - Physical Desktop runtime directory containing the primary-runtime payload and Node launchers.
 * @returns Completion of the selected CLI command; profile plugins own their process lifetime.
 */
export declare function runDesktopCli(supportDir: string): Promise<void>;
//# sourceMappingURL=cli.d.ts.map