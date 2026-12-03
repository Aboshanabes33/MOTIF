/**
 * Model-route adapter that delegates every request to one configured
 * command-line backend and returns only its final answer as the assistant
 * message. The Session, its log, and its turns stay ordinary; only the model
 * call leaves the Host.
 *
 * @module @deepseek-ai/dsh-llm-motif-relay/adapter
 */
import { LlmAdapter, LlmError } from '@deepseek-ai/dsh-llm';
import { conversationSummary, latestEditRequest } from "./conversation.js";
import { cancelledFailure, detectSignInState, failureFromError, failureFromResult, missingSignInFailure, timeoutFailureFor, } from "./failure.js";
import { buildRelayTask } from "./task.js";
function failureError(failure) {
    return new LlmError(failure.message, failure.code);
}
function textOf(result) {
    return result.output
        .filter((block) => block.type === 'text')
        .map(block => block.text)
        .join('');
}
/**
 * Stream one relay send as text chunks.
 *
 * The request's `sessionId` selects the live Agent and Brand folder; the last
 * user text becomes the Edit Request; earlier messages become the conversation
 * digest. Nothing else from the assembled request reaches the child.
 */
export class RelayAdapter extends LlmAdapter {
    options;
    constructor(options) {
        super();
        this.options = options;
    }
    /**
     * Describe this route for selectors and diagnostics.
     * @param provider - route this adapter registered.
     * @returns the route id and its display label.
     */
    providerInfo(provider) {
        return { id: provider, name: `${this.options.displayName} (relay)` };
    }
    /**
     * Advertise every model this route was configured with.
     * @param provider - route this adapter registered.
     * @returns the configured models in declaration order.
     */
    listModels(provider) {
        return Promise.resolve(this.options.models.map(model => ({
            provider,
            id: model.id,
            name: model.name,
            ...model.description === undefined ? {} : { description: model.description },
        })));
    }
    /**
     * Resolve the relay model without network I/O.
     * @param provider - route this adapter registered.
     * @param model - exact model id.
     * @returns provider/model identity only.
     */
    resolveModel(provider, model) {
        return Promise.resolve({ provider, id: model, name: model });
    }
    /**
     * Delegate one assembled model request and stream the child's final answer.
     * @param options - assembled request; `sessionId` selects the Session and `messages` supply the task.
     * @returns one text block and a terminal `stop` finish, or a thrown `LlmError` for a classified failure.
     */
    async *stream(options) {
        const sessionId = options.sessionId;
        if (sessionId === undefined) {
            throw new LlmError('motif-relay: the relay needs the Session identity stamped by the loop', 'INVALID_REQUEST');
        }
        if (options.purpose !== undefined) {
            throw new LlmError(`motif-relay: auxiliary model calls (${options.purpose}) are not relayed to a command-line agent`, 'INVALID_REQUEST');
        }
        const target = this.options.host.resolve(sessionId);
        if (target === undefined) {
            throw new LlmError('motif-relay: no live Agent owns this Session', 'INVALID_REQUEST');
        }
        const editRequest = latestEditRequest(options.messages);
        if (editRequest === undefined) {
            throw new LlmError('motif-relay: the request carries no Edit Request text', 'INVALID_REQUEST');
        }
        const selected = this.options.models.find(model => model.id === (options.model ?? this.options.defaultModel));
        if (selected === undefined) {
            throw new LlmError(`motif-relay: model ${JSON.stringify(options.model ?? this.options.defaultModel)} is not offered by ${this.options.displayName}; configured: ${this.options.models.map(model => model.id).join(', ')}`, 'INVALID_REQUEST');
        }
        const apiKeyMode = await this.options.host.hasApiKey?.(selected.backend) === true;
        const context = {
            apiKeyMode,
            backend: selected.backend,
            timeoutMs: this.options.limits.timeoutMs,
            signIn: apiKeyMode
                ? 'present' : detectSignInState(selected.backend, this.options.signIn),
        };
        if (context.signIn === 'absent') {
            throw failureError(missingSignInFailure(context));
        }
        this.options.host.status(sessionId, selected.backend, selected.id, 'started');
        if (options.signal?.aborted === true) {
            throw new LlmError('motif-relay: the send was cancelled before the run started', 'ABORTED');
        }
        // Deadline and cancellation cover every stage after `started`, including
        // Brand snapshot and task preparation, so a slow or failing read cannot
        // leave the send in a non-terminal state.
        const controller = new AbortController();
        let timedOut = false;
        const onAbort = () => { controller.abort(); };
        options.signal?.addEventListener('abort', onAbort, { once: true });
        const timer = setTimeout(() => {
            timedOut = true;
            controller.abort();
        }, this.options.limits.timeoutMs);
        const release = () => {
            clearTimeout(timer);
            options.signal?.removeEventListener('abort', onAbort);
        };
        // Terminal status is published exactly once per send, from any stage.
        let terminalEmitted = false;
        const emitTerminal = (status) => {
            if (terminalEmitted)
                return;
            terminalEmitted = true;
            this.options.host.status(sessionId, selected.backend, selected.id, status);
        };
        const aborted = new Promise((_resolve, reject) => {
            controller.signal.addEventListener('abort', () => {
                reject(timedOut ? timeoutFailureFor(context) : cancelledFailure(context));
            }, { once: true });
        });
        // The race rejection stays armed for the run stage; never let an
        // unlistened rejection surface after the send already settled.
        aborted.catch(() => { });
        const toFailure = (error) => {
            const failure = isRelayFailure(error) ? error : failureFromError(error, context);
            if (failure.kind !== 'cancelled')
                emitTerminal('failed');
            return failureError(failure);
        };
        let task;
        try {
            const prepare = (async () => {
                const brand = await this.options.host.readBrand(target.brandRoot);
                return buildRelayTask({
                    editRequest,
                    brand: brand.definition,
                    timelineFiles: brand.timelineFiles,
                    conversation: conversationSummary(options.messages, this.options.limits.conversation),
                });
            })();
            prepare.catch(() => { }); // the race below owns the outcome
            task = await Promise.race([prepare, aborted]);
        }
        catch (error) {
            release();
            throw toFailure(error);
        }
        let activation;
        try {
            activation = await this.options.host.start({
                parent: target.agent,
                provider: selected.provider,
                prompt: [{ type: 'text', text: task }],
                signal: controller.signal,
            });
        }
        catch (error) {
            release();
            throw toFailure(error);
        }
        this.options.host.status(sessionId, selected.backend, selected.id, 'working');
        let result;
        try {
            result = await Promise.race([activation.result, aborted]);
        }
        catch (error) {
            await activation.dispose().then(() => undefined, () => undefined);
            release();
            throw toFailure(error);
        }
        release();
        const failure = failureFromResult(result, context);
        if (failure !== undefined) {
            if (failure.kind !== 'cancelled')
                emitTerminal('failed');
            throw failureError(failure);
        }
        emitTerminal('finished');
        const answer = textOf(result);
        yield { type: 'block-start', index: 0, blockType: 'text' };
        yield { type: 'text-delta', index: 0, text: answer };
        yield { type: 'block-end', index: 0, block: { type: 'text', text: answer } };
        yield { type: 'finish', reason: { kind: 'stop' } };
    }
}
function isRelayFailure(value) {
    return typeof value === 'object'
        && value !== null
        && 'kind' in value
        && 'message' in value
        && 'code' in value;
}
//# sourceMappingURL=adapter.js.map