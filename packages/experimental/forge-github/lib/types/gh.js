/** Runs the GitHub CLI on the host with a scrubbed, non-interactive environment. */
import { scrubbedParentEnv } from '@deepseek-ai/dsh-subprocess';
import { execa } from 'execa';
/** Thrown when the `gh` executable cannot start, for example because it is not installed. */
export class GhUnavailableError extends Error {
    name = 'GhUnavailableError';
}
/** Thrown when one invocation outlives `timeoutMs`; the process is killed. */
export class GhTimeoutError extends Error {
    name = 'GhTimeoutError';
}
/** Thrown when an output stream exceeds `maxOutputBytes`; the process is killed. */
export class GhOutputLimitError extends Error {
    name = 'GhOutputLimitError';
}
/**
 * Build a runner for `gh` on the host. The child inherits the scrubbed parent
 * environment, so variables whose names contain KEY, PASSWORD, SECRET, or
 * TOKEN never reach it and `gh` authenticates from its own credential store.
 * Prompts, update notices, pagers, and colors are disabled.
 * @param config - executable and limits.
 * @returns the runner.
 */
export function ghRunner(config) {
    return async (args, signal, input) => {
        const result = await execa(config.ghCommand, args, {
            env: { ...scrubbedParentEnv(), GH_PROMPT_DISABLED: '1', GH_NO_UPDATE_NOTIFIER: '1', GH_PAGER: '', NO_COLOR: '1', CLICOLOR: '0' },
            extendEnv: false,
            ...input === undefined ? { stdin: 'ignore' } : { input },
            reject: false,
            timeout: config.timeoutMs,
            cancelSignal: signal,
            maxBuffer: config.maxOutputBytes,
        });
        const command = ['gh', ...args.slice(0, 1)].join(' ');
        if (result.isCanceled)
            throw signal.reason;
        if (result.timedOut)
            throw new GhTimeoutError(`${command} timed out after ${config.timeoutMs}ms`);
        if (result.isMaxBuffer)
            throw new GhOutputLimitError(`${command} output exceeds maxOutputBytes`);
        // A result without an exit code failed before the process ran; execa then always sets shortMessage.
        if (result.exitCode === undefined)
            throw new GhUnavailableError(`gh could not start: ${String(result.shortMessage)}`);
        return { exitCode: result.exitCode, stdout: result.stdout, stderr: result.stderr };
    };
}
//# sourceMappingURL=gh.js.map