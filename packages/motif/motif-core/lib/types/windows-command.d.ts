export interface CommandLaunch {
    file: string;
    args: readonly string[];
}
export declare function resolveWindowsCommand(command: string, args: readonly string[], options?: {
    platform?: string;
    env?: NodeJS.ProcessEnv;
    exists?: (path: string) => boolean;
    read?: (path: string) => string;
}): CommandLaunch;
//# sourceMappingURL=windows-command.d.ts.map