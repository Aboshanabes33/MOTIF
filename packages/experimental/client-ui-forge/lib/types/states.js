/**
 * The last known state of every change request that a listed Session binds,
 * for the Session list. One run starts with the first stream and stops with
 * the last: it reads the stored states, lists the Sessions with their
 * bindings, follows binding changes of loaded Sessions, and polls each bound
 * change request, once however many Sessions bind it. The forge service
 * owns polling cadence and terminal-state refresh. Every state change is stored, so a restart shows it before the
 * first poll.
 */
import { createHash } from 'node:crypto';
import { z } from 'zod';
import { defineDomain } from '@deepseek-ai/dsh-storage-domain';
const stateSchema = z.object({
    url: z.string().min(1),
    number: z.number().int().positive(),
    title: z.string(),
    state: z.enum(['open', 'merged', 'closed']),
    draft: z.boolean(),
    checksRollup: z.enum(['none', 'pending', 'success', 'failure']),
    reviewDecision: z.enum(['none', 'review-required', 'approved', 'changes-requested']),
    mergeability: z.enum(['mergeable', 'conflicting', 'unknown']),
}).strict();
/** Stored states keyed by {@link storedKey}; derived data, so a record that fails its schema is set aside. */
export const changeRequestStatesDomain = defineDomain({
    name: 'forge_panel_change_requests',
    version: 1,
    layout: 'per-record',
    invalidRecords: 'backup-and-skip',
    tables: { states: { valueSchema: stateSchema } },
});
/**
 * The storage key of a change request's state: a path-safe digest of its URL.
 * @param url - the change request's web URL.
 * @returns the key.
 */
export function storedKey(url) {
    return createHash('sha256').update(url).digest('hex');
}
function listStateOf(snapshot, url) {
    return {
        url,
        number: snapshot.ref.number,
        title: snapshot.title,
        state: snapshot.state,
        draft: snapshot.draft,
        checksRollup: snapshot.checksRollup,
        reviewDecision: snapshot.reviewDecision,
        mergeability: snapshot.mergeability,
    };
}
function sameState(left, right) {
    return left !== undefined && left.title === right.title && left.state === right.state && left.draft === right.draft
        && left.checksRollup === right.checksRollup && left.reviewDecision === right.reviewDecision
        && left.mergeability === right.mergeability && left.number === right.number;
}
/** One stream's pending changes, coalesced by URL until the reader takes them. */
class Reader {
    allowed;
    signal;
    pending = new Map();
    wake;
    ended = false;
    completion = Promise.withResolvers();
    closed = this.completion.promise;
    abort = () => { this.end(); };
    constructor(allowed, signal) {
        this.allowed = allowed;
        this.signal = signal;
        signal.addEventListener('abort', this.abort, { once: true });
    }
    push(state) {
        if (this.ended)
            return;
        this.pending.set(state.url, state);
        this.wake?.();
    }
    end() {
        this.ended = true;
        this.pending.clear();
        this.completion.resolve(undefined);
        this.wake?.();
    }
    dispose() {
        this.signal.removeEventListener('abort', this.abort);
        this.end();
    }
    async *frames() {
        while (!this.ended) {
            if (this.pending.size === 0) {
                await new Promise((resolve) => { this.wake = resolve; });
                this.wake = undefined;
                continue;
            }
            const states = [...this.pending.values()];
            this.pending = new Map();
            yield { type: 'changed', states };
        }
    }
}
/** The state of one run: stored and polled states, who binds what, and the polls. */
class Run {
    sources;
    readers;
    storage;
    states = new Map();
    sessionsOf = new Map();
    urlsOf = new Map();
    polls = new Map();
    stopBindings;
    startupBindings = new Map();
    starting = true;
    writes = new Set();
    stopped = false;
    constructor(sources, readers, storage) {
        this.sources = sources;
        this.readers = readers;
        this.storage = storage;
        for (const [, state] of storage.table.entries())
            this.states.set(state.url, state);
        // Subscribe before listing; updates received during the read supersede its snapshot.
        this.stopBindings = sources.onBindings((id, urls) => {
            if (this.starting)
                this.startupBindings.set(id, urls);
            else
                this.bind(id, urls);
        });
    }
    async start(signal) {
        const listed = await this.sources.sessions(signal);
        signal.throwIfAborted();
        const updates = this.startupBindings;
        for (const session of listed) {
            const urls = updates.get(session.id) ?? session.urls;
            if (urls !== undefined)
                this.bind(session.id, urls);
        }
        this.starting = false;
        for (const [id, urls] of updates)
            this.bind(id, urls);
        updates.clear();
        // An uncached Session may still bind a stored request; absence is not established yet.
        if (listed.some(session => session.urls === undefined))
            return;
        for (const [url] of this.states) {
            if (this.sessionsOf.has(url))
                continue;
            this.states.delete(url);
            this.write(() => this.storage.table.delete(storedKey(url)));
        }
    }
    /** The known states of every change request that some Session the reader may read binds. */
    visible(allowed) {
        const states = [];
        for (const [url, ids] of this.sessionsOf) {
            const state = this.states.get(url);
            if (state !== undefined && [...ids].some(allowed))
                states.push(state);
        }
        return states;
    }
    async stop() {
        this.stopped = true;
        this.stopBindings();
        for (const stop of this.polls.values())
            stop();
        this.polls.clear();
        try {
            await Promise.all(this.writes);
        }
        finally {
            await this.storage.close();
        }
    }
    bind(id, urls) {
        const next = new Set(urls);
        const previous = this.urlsOf.get(id) ?? new Set();
        this.urlsOf.set(id, next);
        for (const url of previous) {
            if (next.has(url))
                continue;
            const ids = this.sessionsOf.get(url);
            ids?.delete(id);
            if (ids !== undefined && ids.size === 0) {
                this.sessionsOf.delete(url);
                this.polls.get(url)?.();
                this.polls.delete(url);
            }
        }
        for (const url of next) {
            if (previous.has(url))
                continue;
            const ids = this.sessionsOf.get(url) ?? new Set();
            ids.add(id);
            this.sessionsOf.set(url, ids);
            const state = this.states.get(url);
            if (state !== undefined)
                for (const reader of this.readers)
                    if (reader.allowed(id))
                        reader.push(state);
            this.poll(url, ids);
        }
    }
    /** Poll a bound change request; `ids` is the live set of Sessions binding it, which outlives the poll. */
    poll(url, ids) {
        if (this.polls.has(url))
            return;
        const ref = this.sources.refOf(url);
        if (ref === undefined)
            return;
        this.polls.set(url, this.sources.watch(ref, (update) => {
            if ('failure' in update)
                return;
            this.settle(url, ids, listStateOf(update.snapshot, url));
        }));
    }
    settle(url, ids, state) {
        if (this.stopped || sameState(this.states.get(url), state))
            return;
        this.states.set(url, state);
        this.write(() => this.storage.table.put(storedKey(url), state));
        for (const reader of this.readers)
            if ([...ids].some(reader.allowed))
                reader.push(state);
    }
    write(operation) {
        const task = operation().then(() => undefined, (error) => { this.sources.report(error); });
        this.writes.add(task);
        void task.then(() => { this.writes.delete(task); });
    }
}
/** Streams the states of the change requests that listed Sessions bind. */
export class ChangeRequestStates {
    sources;
    readers = new Set();
    stopping = Promise.resolve();
    disposed = false;
    run;
    /** @param sources - what runs read, follow, and poll. */
    constructor(sources) {
        this.sources = sources;
    }
    /**
     * Stream the known states the reader may see first, then each state that
     * changes or becomes visible to it. The stream ends when `signal` aborts or
     * the hub is disposed.
     * @param allowed - whether the reader may read a Session.
     * @param signal - ends the stream.
     * @returns frames in publication order.
     */
    async *stream(allowed, signal) {
        signal.throwIfAborted();
        if (this.disposed)
            return;
        const reader = new Reader(allowed, signal);
        this.readers.add(reader);
        try {
            const run = await Promise.race([this.ensureRun(), reader.closed.then(() => undefined)]);
            // A run that the hub stopped while it started leaves nothing to read.
            if (run === undefined)
                return;
            yield { type: 'baseline', states: run.visible(allowed) };
            yield* reader.frames();
        }
        finally {
            reader.dispose();
            this.readers.delete(reader);
            if (this.readers.size === 0)
                await this.stopRun();
        }
    }
    /**
     * End every stream, stop polling, and wait for initialization, accepted writes, and storage closure.
     * @returns settles after all owned work stops; subsequent streams end without starting work.
     */
    async dispose() {
        this.disposed = true;
        for (const reader of this.readers)
            reader.end();
        await this.stopRun();
    }
    ensureRun() {
        if (this.run !== undefined)
            return this.run.started;
        const aborter = new AbortController();
        const preceding = this.stopping;
        const started = (async () => {
            await preceding;
            aborter.signal.throwIfAborted();
            const storage = await this.sources.open();
            let run;
            try {
                aborter.signal.throwIfAborted();
                run = new Run(this.sources, this.readers, storage);
                await run.start(aborter.signal);
                return run;
            }
            catch (error) {
                if (run === undefined)
                    await storage.close();
                else
                    await run.stop();
                throw error;
            }
        })();
        this.run = { started, aborter };
        return started;
    }
    stopRun() {
        const current = this.run;
        if (current === undefined)
            return this.stopping;
        this.run = undefined;
        current.aborter.abort();
        this.stopping = current.started.then(run => run?.stop(), (error) => {
            void error; // Initialization failure is reported to the stream that awaited it.
        });
        return this.stopping;
    }
}
//# sourceMappingURL=states.js.map