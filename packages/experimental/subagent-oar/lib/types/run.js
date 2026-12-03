/**
 * One-shot OAR execution, root-answer selection, and owned session disposal.
 * Native records remain in OAR; DSH receives assistant text and fixed failure facts.
 *
 * @module @deepseek-ai/dsh-experimental-subagent-oar/run
 */
import { randomUUID } from 'node:crypto';
import { awaitTurnEnd } from '@botiverse/oar/observe';
import { brandString } from '@deepseek-ai/dsh-brand';
import { HarnessError } from '@deepseek-ai/dsh-error';
import { assertUsableCwd, settleRunResult, subprocessRunHandle, } from '@deepseek-ai/dsh-subagent';
import { assertNever } from '@deepseek-ai/dsh-util-values';
import { oarEnvironment } from "./environment.js";
const failureAdvice = {
    installation: 'Install and authenticate the selected runtime before retrying.',
    startup: 'Check the runtime installation, authentication, and launch settings.',
    turn: 'Check the selected runtime and its account before retrying.',
    abort: 'The runtime did not accept interruption; session disposal was requested.',
    dispose: 'The runtime may still be active; check it before starting another task.',
};
/**
 * Every {@link OarFailure} code:
 * - `OAR_INVALID_TASK` — the task is empty or contains a non-text block; send one non-empty text task.
 * - `OAR_RUNTIME_UNAVAILABLE` — the selected runtime is unsupported, not installed, or its installation probe failed;
 *   install and authenticate it before retrying.
 * - `OAR_START_FAILED` — the runtime could not open or publish a session; check its installation, authentication, and launch settings.
 * - `OAR_TURN_FAILED` — the native turn failed or was rejected; check the runtime and its account before retrying.
 * - `OAR_ABORT_FAILED` — the runtime did not accept interruption; session disposal was requested.
 * - `OAR_DISPOSE_FAILED` — session disposal failed and the runtime may still be active; check it before starting another task.
 */
export const OAR_FAILURE_CODES = [
    'OAR_INVALID_TASK',
    'OAR_RUNTIME_UNAVAILABLE',
    'OAR_START_FAILED',
    'OAR_TURN_FAILED',
    'OAR_ABORT_FAILED',
    'OAR_DISPOSE_FAILED',
];
const stageCodes = {
    installation: 'OAR_RUNTIME_UNAVAILABLE',
    startup: 'OAR_START_FAILED',
    turn: 'OAR_TURN_FAILED',
    abort: 'OAR_ABORT_FAILED',
    dispose: 'OAR_DISPOSE_FAILED',
};
/** OAR delegation failure carrying a stable {@link OarFailureCode}; native causes stay in `cause` and can contain secrets. */
export class OarFailure extends HarnessError {
    code;
    /**
     * @param message - safe summary without native detail.
     * @param code - failure class.
     * @param options - native cause, retained for local debugging.
     */
    constructor(message, code, options) {
        super(message, code, options);
        this.name = 'OarFailure';
        this.code = code;
    }
}
/** Build the safe stage and category summary for one native failure. */
function stageFailure(stage, category, options) {
    const message = `OAR subagent failure (stage: ${stage}; category: ${category}). ${failureAdvice[stage]}`;
    return new OarFailure(message, stageCodes[stage], options);
}
function reportFailure(spec, error) {
    try {
        spec.onError?.(error, 'error');
    }
    catch (_error) {
        // A diagnostic observer cannot replace the run's result or cleanup failure.
    }
}
/**
 * Validate one text task before opening a native session.
 * @param prompt - content supplied by the shared subagent service.
 * @returns the text blocks in their original order, without inserted separators.
 * @throws {OarFailure} `OAR_INVALID_TASK` when the task is empty or contains a non-text block.
 */
export function textTask(prompt) {
    if (prompt.length === 0) {
        throw new OarFailure('subagent-oar: the one-shot task must contain only text blocks', 'OAR_INVALID_TASK');
    }
    const texts = [];
    for (const block of prompt) {
        if (block.type !== 'text') {
            throw new OarFailure('subagent-oar: the one-shot task must contain only text blocks', 'OAR_INVALID_TASK');
        }
        texts.push(block.text);
    }
    if (texts.every(text => text.trim().length === 0)) {
        throw new OarFailure('subagent-oar: the one-shot task must not be empty', 'OAR_INVALID_TASK');
    }
    return texts.join('');
}
/** Cancellation remains live across native startup and cleanup awaits. */
function isAborted(signal) {
    return signal.aborted;
}
/** The caller cancelled delegation before the run was published. */
function cancellationFailure() {
    return new DOMException('OAR subagent startup was cancelled', 'AbortError');
}
async function disposeSession(session, spec) {
    try {
        await session.dispose();
    }
    catch (error) {
        const failure = stageFailure('dispose', 'unknown', { cause: error });
        reportFailure(spec, failure);
        throw failure;
    }
}
function completedTurn(outcome, output) {
    switch (outcome.kind) {
        case 'completed':
            return { output, stopReason: 'completed' };
        case 'aborted':
            return { output, stopReason: 'aborted' };
        case 'failed':
            return {
                output,
                stopReason: 'error',
                diagnostic: stageFailure('turn', outcome.failure).message,
            };
        /* v8 ignore next -- OAR supplies the closed TurnOutcome union; native parsing belongs to its adapters. */
        default: return assertNever(outcome);
    }
}
function publishRun(session, prompt, request, spec) {
    const stopped = Promise.withResolvers();
    const messages = new Map();
    let streamedText = '';
    let phase = 'running';
    let disposal;
    const collectOutput = () => {
        let answer = streamedText;
        for (const text of messages.values()) {
            if (text.length > 0)
                answer = text;
        }
        return answer.length === 0 ? [] : [{ type: 'text', text: answer }];
    };
    const dispose = () => disposal ??= disposeSession(session, spec);
    const abort = async () => {
        try {
            await session.abort();
        }
        catch (error) {
            reportFailure(spec, stageFailure('abort', 'unknown', { cause: error }));
        }
    };
    const interrupt = (reason) => {
        if (phase !== 'running')
            return;
        phase = reason;
        stopped.resolve({
            output: collectOutput(),
            stopReason: reason === 'cancelled' ? 'aborted' : 'error',
            ...reason === 'timeout' ? {
                diagnostic: 'OAR subagent exceeded its execution timeout. Increase timeoutMs or use a smaller task.',
            } : {},
        });
        void abort();
        // The run handle awaits the same disposal; observe its rejection while cancellation settles.
        void dispose().catch((_error) => { });
    };
    const onAbort = () => { interrupt('cancelled'); };
    const unsubscribe = session.events((event) => {
        if (event.sessionId !== session.id || event.agentPath.length !== 0 || event.kind !== 'text_delta')
            return;
        streamedText += event.text;
        if (event.messageId !== undefined) {
            messages.set(event.messageId, (messages.get(event.messageId) ?? '') + event.text);
        }
    }, { cursor: { sessionId: session.id, afterSeq: -1 } });
    request.signal.addEventListener('abort', onAbort, { once: true });
    if (isAborted(request.signal))
        onAbort();
    const timer = spec.timeoutMs === undefined ? undefined : setTimeout(() => { interrupt('timeout'); }, spec.timeoutMs);
    const runTurn = async () => {
        const inputId = randomUUID();
        const admitted = await session.prompt(prompt, { inputId });
        if (admitted.kind === 'rejected') {
            return {
                output: collectOutput(),
                stopReason: 'error',
                diagnostic: stageFailure('turn', admitted.code).message,
            };
        }
        const outcome = await awaitTurnEnd(session, admitted.seq, inputId);
        return completedTurn(outcome, collectOutput());
    };
    const result = settleRunResult({
        attempt: async () => {
            if (phase !== 'running')
                return stopped.promise;
            try {
                return await Promise.race([
                    runTurn(),
                    stopped.promise,
                ]);
            }
            catch (error) {
                throw stageFailure('turn', 'unknown', { cause: error });
            }
        },
        collectOutput,
        collectDiagnostic: () => stageFailure('turn', 'unknown').message,
        cancelled: () => phase === 'cancelled',
        onError: spec.onError,
        signal: request.signal,
        onAbort,
    }).finally(() => {
        clearTimeout(timer);
        unsubscribe();
        if (phase === 'running')
            phase = 'settled';
    });
    return subprocessRunHandle({
        id: brandString(randomUUID()),
        result,
        signal: request.signal,
        onAbort,
        requestCancel: onAbort,
        teardown: async () => {
            await dispose();
            await result;
        },
    });
}
/**
 * Open one OAR session and return a one-shot DSH run. OAR cannot interrupt session
 * startup; cancellation during that await disposes the returned session before rejection.
 * @param request - text task, resolved child directory, parent, and cancellation signal.
 * @param spec - selected runtime, native settings, deadline, and safe diagnostic observer.
 * @returns the run after native session creation; post-publication failures settle through result.
 */
export async function startOarRun(request, spec) {
    const prompt = textTask(request.prompt);
    if (isAborted(request.signal))
        throw cancellationFailure();
    const cwd = assertUsableCwd('subagent-oar', 'child cwd', request.cwd);
    let installation;
    try {
        installation = await spec.runtime.installation?.({ env: oarEnvironment(spec.env) });
    }
    catch (error) {
        const failure = stageFailure('installation', 'unknown', { cause: error });
        reportFailure(spec, failure);
        throw failure;
    }
    if (isAborted(request.signal))
        throw cancellationFailure();
    if (installation === undefined || installation.kind === 'unsupported') {
        throw stageFailure('installation', 'unsupported');
    }
    if (installation.kind === 'not_found') {
        throw stageFailure('installation', 'not-found');
    }
    let session;
    try {
        session = await spec.runtime.session(installation, {
            cwd,
            ...spec.model === undefined ? {} : { model: spec.model },
            ...spec.effort === undefined ? {} : { effort: spec.effort },
            env: oarEnvironment(spec.env),
            launchArgs: spec.launchArgs,
        });
    }
    catch (error) {
        if (isAborted(request.signal))
            throw cancellationFailure();
        const failure = stageFailure('startup', 'unknown', { cause: error });
        reportFailure(spec, failure);
        throw failure;
    }
    if (isAborted(request.signal)) {
        await disposeSession(session, spec);
        throw cancellationFailure();
    }
    let run;
    try {
        run = publishRun(session, prompt, request, spec);
    }
    catch (error) {
        const failure = stageFailure('startup', 'unknown', { cause: error });
        reportFailure(spec, failure);
        await disposeSession(session, spec);
        throw failure;
    }
    if (isAborted(request.signal)) {
        await run.dispose();
        throw cancellationFailure();
    }
    return run;
}
//# sourceMappingURL=run.js.map