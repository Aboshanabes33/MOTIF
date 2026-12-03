/**
 * Native AI-account connection: detect the official command-line tool, install
 * it when missing, start its own sign-in, and prove the result with one short
 * request. No token is read, copied, or stored.
 *
 * @module @deepseek-ai/dsh-motif-core/connection
 */
import type { MotifActionResult, MotifBackend, MotifConnection } from './types.ts';
/** Commands a deployment can override for tests or a non-standard installation. */
export interface MotifCommands {
    /** Claude Code executable (default `claude`). */
    readonly claudeCode: string;
    /** Codex executable (default `codex`). */
    readonly codex: string;
}
/** Default executable names. */
export declare const DEFAULT_COMMANDS: MotifCommands;
/** Host integrations replaceable by tests. */
export interface ConnectionInternals {
    /** Platform override for executable resolution (default `process.platform`). */
    readonly platform?: NodeJS.Platform;
    /** Environment used for credential paths and child processes. */
    readonly env?: NodeJS.ProcessEnv;
    /** Override the existence probe. */
    readonly exists?: (path: string) => boolean;
    /** Override `execFile` for version/test calls. */
    readonly exec?: (file: string, args: readonly string[], options: {
        timeout: number;
        maxBuffer?: number;
    }) => Promise<{
        stdout: string;
        stderr: string;
    }>;
    /** Override the detached sign-in spawn. */
    readonly spawn?: (file: string, args: readonly string[]) => SignInChild;
}
/** The slice of a spawned sign-in process the launch confirmation needs. */
export interface SignInChild {
    unref(): void;
    on(event: 'error', listener: (error: Error) => void): unknown;
    on(event: 'spawn', listener: () => void): unknown;
}
/** Invalidate only this host context and provider. In-flight stale probes cannot repopulate the cache. */
export declare function invalidateConnectionProbe(backend: MotifBackend, commands?: MotifCommands, internals?: ConnectionInternals): void;
/**
 * Spell one command the way the current platform can execute it directly.
 *
 * npm-installed command-line tools ship a `<name>.cmd` shim on Windows, and
 * `execFile`/`spawn` resolve no `PATHEXT` there, so a bare name cannot run
 * without the extension. Only bare names gain the extension: an absolute or
 * relative path (with separators) or a name already carrying one is used
 * exactly as configured, which keeps paths with spaces intact - arguments
 * always travel as an array and nothing is interpolated through a shell.
 * @param command - configured executable name or path.
 * @param platform - platform the spelling is for.
 * @returns the executable to pass to `execFile`/`spawn`.
 */
export declare function platformExecutable(command: string, platform: string): string;
/**
 * Read both connection cards without starting a process beyond `--version`.
 * Both probes start before either is awaited, so one slow or failing tool
 * never delays the other's card; the returned order stays deterministic.
 * @param commands - executable names.
 * @param internals - test seams.
 * @returns one card per backend.
 */
export declare function inspectConnections(commands?: MotifCommands, internals?: ConnectionInternals): Promise<MotifConnection[]>;
/**
 * Install the official tool when it is missing.
 * @param backend - backend to install.
 * @param commands - executable names.
 * @param internals - test seams.
 * @returns the outcome and one display sentence.
 */
export declare function installBackend(backend: MotifBackend, commands?: MotifCommands, internals?: ConnectionInternals): Promise<MotifActionResult>;
/**
 * Terminal launchers interpolate the command into a host string (AppleScript
 * on macOS, `cmd start` arguments on Windows), so a configured command name
 * carrying quoting or command-separator characters would change what the
 * terminal runs. Such a command skips the windowed launchers entirely; the
 * detached spawn fallback passes arguments as an array and stays safe.
 * @param command - configured executable name or path.
 * @returns true when interpolation cannot alter the launched command.
 */
export declare function terminalSafeCommand(command: string): boolean;
/**
 * Start the provider's own sign-in flow. The process owns the browser and the
 * credentials; Motif only starts it and later re-reads the native evidence.
 * `login` is interactive, so Motif first tries to open it in a real terminal
 * window; without any terminal it starts the command detached and says so
 * honestly. Success is only reported after the launch is confirmed.
 * @param backend - backend to sign in.
 * @param commands - executable names.
 * @param internals - test seams.
 * @returns the outcome and one display sentence.
 */
export declare function signInBackend(backend: MotifBackend, commands?: MotifCommands, internals?: ConnectionInternals): Promise<MotifActionResult>;
/**
 * Send one short request through the official tool.
 * @param backend - backend to test.
 * @param commands - executable names.
 * @param internals - test seams.
 * @returns the outcome and one display sentence.
 */
export declare function testBackend(backend: MotifBackend, commands?: MotifCommands, internals?: ConnectionInternals): Promise<MotifActionResult>;
//# sourceMappingURL=connection.d.ts.map