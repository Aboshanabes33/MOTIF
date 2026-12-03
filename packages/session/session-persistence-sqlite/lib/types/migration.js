import { HarnessError } from '@deepseek-ai/dsh-llm';
import { setTimeout } from 'node:timers/promises';
import { SessionAlreadyOwnedError } from '@deepseek-ai/dsh-session-persistence';
/** Owns pending legacy opens until import, ownership handoff, and cleanup finish. */
export class LegacySessionMigration {
    jsonl;
    sqlite;
    selected;
    publish;
    pending = new Map();
    closing = false;
    stopped = new AbortController();
    constructor(jsonl, sqlite, selected, publish) {
        this.jsonl = jsonl;
        this.sqlite = sqlite;
        this.selected = selected;
        this.publish = publish;
    }
    /**
     * Serialize legacy opens within this provider. Readers wait for another provider's import; writers reject contention.
     * @param id - legacy Session identity.
     * @param access - requested access after import.
     * @param options - optional cancellation checked when the queued open starts.
     * @returns SQLite handle; a write handle retains the import lease without a release/reacquire gap.
     */
    open(id, access, options) {
        if (this.closing)
            return Promise.reject(new HarnessError('Session migration is closing', 'SESSION_STORAGE_CLOSED'));
        const previous = this.pending.get(id) ?? Promise.resolve();
        const next = previous.catch((_error) => { })
            .then(() => this.migrate(id, access, options?.signal));
        this.pending.set(id, next);
        const settled = () => { if (this.pending.get(id) === next)
            this.pending.delete(id); };
        void next.then(settled, settled);
        return next;
    }
    async migrate(id, access, signal) {
        signal?.throwIfAborted();
        // The caller observed no SQLite row before queueing; the lease loop below rechecks before each attempt.
        // Header inspection does not decode history; the full snapshot is read only under ownership.
        const metadata = await this.jsonl.stat(id, signal === undefined ? undefined : { signal });
        if (metadata === undefined) {
            // A Session committed to SQLite while this open was queued has no legacy metadata.
            if (await this.selected(id))
                return this.sqlite.open(id, access, signal);
            // The reader owns precise absent/malformed-header diagnostics.
            await this.jsonl.prepare(id, signal);
            throw new HarnessError('Legacy Session has no readable metadata', 'SESSION_STORAGE_CORRUPT');
        }
        let lease;
        const waitingSignal = signal === undefined ? this.stopped.signal : AbortSignal.any([signal, this.stopped.signal]);
        for (;;) {
            waitingSignal.throwIfAborted();
            if (await this.selected(id))
                return this.sqlite.open(id, access, signal);
            try {
                lease = await this.sqlite.acquireSessionLease(metadata.header);
                break;
            }
            catch (error) {
                if (access !== 'read' || !(error instanceof SessionAlreadyOwnedError))
                    throw error;
                // Kernel leases have no completion notification; observe the committed row between acquisition attempts.
                await setTimeout(50, undefined, { signal: waitingSignal });
            }
        }
        let handle;
        try {
            signal?.throwIfAborted();
            if (!await this.selected(id)) {
                const prepared = await this.jsonl.prepare(id, signal);
                await prepared.commit(snapshot => this.sqlite.importLegacy(snapshot.header, snapshot.inheritedEventCount, snapshot.events, signal));
            }
            else
                await this.publish(id);
            signal?.throwIfAborted();
            handle = await this.sqlite.open(id, access, signal, access === 'write' ? lease : undefined);
            if (access === 'write')
                lease = undefined;
            else {
                const imported = lease;
                lease = undefined;
                await imported.release();
            }
            return handle;
        }
        catch (error) {
            const cleanup = await Promise.allSettled([handle?.close(), lease?.release()]);
            const failures = cleanup.filter(result => result.status === 'rejected').map((result) => result.reason);
            if (failures.length > 0)
                throw new AggregateError([error, ...failures], 'Session migration and cleanup failed');
            throw error;
        }
    }
    /** Stop admission and settle accepted imports before SQLite closes. @returns settled cleanup. */
    async close() {
        this.closing = true;
        this.stopped.abort(new HarnessError('Session migration is closing', 'SESSION_STORAGE_CLOSED'));
        await Promise.allSettled([...this.pending.values()]);
    }
}
//# sourceMappingURL=migration.js.map