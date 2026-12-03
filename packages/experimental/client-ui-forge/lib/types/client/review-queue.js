/**
 * Browser-persisted review records, the review summary, comment drafts an earlier panel kept in the browser, and the
 * write whose outcome still needs confirmation. New pull request comments go to the pending review on the code host.
 */
import { z } from 'zod';
const line = z.object({ path: z.string(), side: z.enum(['L', 'R']), startLine: z.number().int().positive(), endLine: z.number().int().positive(), body: z.string() });
const commits = z.object({ from: z.string(), to: z.string() }).nullable().default(null);
const selection = z.object({
    source: z.object({ kind: z.literal('change'), url: z.string(), headSha: z.string(), commits }), comment: line.extend({ hunk: z.string() }),
});
const recordedSelection = selection.extend({ source: z.discriminatedUnion('kind', [
        selection.shape.source,
        z.object({ kind: z.literal('local'), scope: z.string(), base: z.string().nullable().default(null), baseRef: z.string().nullable().default(null), commits }),
    ]) });
const record = z.discriminatedUnion('kind', [
    z.object({ kind: z.literal('agent'), selection: recordedSelection }),
    z.object({ kind: z.literal('published'), selection: recordedSelection, url: z.url({ protocol: /^https$/ }) }),
]);
const event = z.enum(['comment', 'approve', 'request-changes']);
const request = z.discriminatedUnion('kind', [
    z.object({ kind: z.literal('comment'), headSha: z.string(), comment: line }),
    z.object({ kind: z.literal('review'), headSha: z.string(), event, body: z.string(), comments: z.array(line) }),
]);
const saved = z.object({
    comments: z.array(selection), records: z.array(record).default([]), body: z.string(), event, uncertain: request.nullable(),
});
/** Stable snapshot for a file without a comment store. */
export const EMPTY_FILE_REVIEW = { threads: [], locked: false, error: null };
/** Initial state of a newly opened review tab. */
export const EMPTY_REVIEW = { comments: [], records: [], body: '', event: 'comment', uncertain: null, error: null };
/** One review tab's drafts and records, retained until its occurrence closes. */
export class ReviewQueue {
    key;
    closed = false;
    state = EMPTY_REVIEW;
    listeners = new Set();
    keys = new WeakMap();
    nextKey = 0;
    files = new Map();
    /** @param key - browser storage key including Session and tab identity. */
    constructor(key) {
        this.key = key;
        try {
            const raw = localStorage.getItem(key);
            if (raw !== null)
                this.state = { ...saved.parse(JSON.parse(raw)), error: null };
        }
        catch (_error) {
            this.state = { ...EMPTY_REVIEW, error: 'load' };
        }
    }
    /** Current queue snapshot, stable between edits and storage failures. */
    getSnapshot = () => this.state;
    /**
     * Clear this tab's records and refuse later completions from its outgoing requests.
     * @returns whether its browser storage was cleared; the in-memory state always closes.
     */
    close() {
        this.closed = true;
        this.state = EMPTY_REVIEW;
        this.files.clear();
        this.emit();
        this.listeners.clear();
        try {
            localStorage.removeItem(this.key);
        }
        catch (_error) {
            return false;
        }
        return true;
    }
    /** Summary subscribed by the surrounding diff; editing draft text does not invalidate its file rows. */
    getStatus = () => `${this.state.comments.length}:${this.state.records.length}:${this.state.error ?? ''}:${this.state.uncertain === null ? 'idle' : 'pending'}`;
    /**
     * Read stable inline records for one path and review source.
     * @param path - repository-relative file path.
     * @param source - PR or local scope; older head commits remain available as outdated comments.
     * @returns records and edit availability, reusing the snapshot when these values are unchanged.
     */
    fileComments(path, source) {
        const matches = (item) => item.comment.path === path && sameReviewSource(item.source, source);
        const threads = [
            ...this.state.records.filter(item => matches(item.selection)).map(item => ({ ...item, key: this.keyOf(item.selection) })),
            ...this.state.comments.filter(matches).map(item => ({ kind: 'pending', selection: item, key: this.keyOf(item) })),
        ];
        const key = JSON.stringify([path, source.kind, source.kind === 'local' ? [source.scope, source.baseRef] : source.url, source.commits]);
        const previous = this.files.get(key);
        const locked = this.state.uncertain !== null;
        if (previous !== undefined && previous.locked === locked && previous.error === this.state.error
            && previous.threads.length === threads.length && previous.threads.every((item, index) => {
            const next = threads[index];
            return next?.selection === item.selection && next.kind === item.kind;
        }))
            return previous;
        const value = { threads, locked, error: this.state.error };
        this.files.set(key, value);
        return value;
    }
    /**
     * Retain an Agent reference at its original code location.
     * @param selection - reference already accepted by the main composer.
     * @returns whether the record was saved.
     */
    recordAgent(selection) {
        return this.save({ ...this.state, records: [...this.state.records, { kind: 'agent', selection }] });
    }
    /**
     * Retain a published comment and settle its outgoing write atomically in browser storage.
     * @param selection - published comment's frozen code location.
     * @param url - confirmed publication URL.
     * @returns whether the receipt and comment were saved.
     */
    published(selection, url) {
        return this.save({ ...this.state, uncertain: null, records: [...this.state.records, { kind: 'published', selection, url }] });
    }
    /**
     * Remove the reference or publication receipt behind an inline record. A comment draft is deleted through `editThread`;
     * a published comment stays on the code host.
     * @param key - browser-store identity from fileComments.
     * @returns the removed record and its position, or null when no record has the key or the removal was not saved.
     */
    removeRecord(key) {
        const index = this.state.records.findIndex(item => this.keyOf(item.selection) === key);
        const record = this.state.records[index];
        if (record === undefined)
            return null;
        return this.save({ ...this.state, records: this.state.records.filter(item => item !== record) }) ? { record, index } : null;
    }
    /**
     * Put a removed record back at its earlier position, or after the remaining records when fewer are left.
     * @param removed - result of removeRecord.
     * @returns whether the record was saved.
     */
    restoreRecord(removed) {
        const records = this.state.records;
        return this.save({ ...this.state, records: [...records.slice(0, removed.index), removed.record, ...records.slice(removed.index)] });
    }
    /**
     * Observe queue edits and storage failures.
     * @param listener - snapshot invalidation.
     * @returns unsubscribe.
     */
    subscribe = (listener) => {
        this.listeners.add(listener);
        return () => { this.listeners.delete(listener); };
    };
    /**
     * Edit or remove a pending comment without changing its captured lines.
     * @param index - comment position.
     * @param body - replacement text, or null to remove.
     * @returns whether saved.
     */
    edit(index, body) {
        if (this.state.uncertain !== null)
            return false;
        return this.save({ ...this.state, comments: this.state.comments.flatMap((item, at) => {
                if (at !== index)
                    return [item];
                if (body === null)
                    return [];
                const next = { ...item, comment: { ...item.comment, body } };
                this.keys.set(next, this.keyOf(item));
                return [next];
            }) });
    }
    /**
     * Edit the currently pending occurrence addressed by an inline record.
     * @param key - browser-store identity from fileComments.
     * @param body - replacement text, or null to remove.
     * @returns whether the occurrence still exists and the edit was saved.
     */
    editThread(key, body) {
        const index = this.state.comments.findIndex(item => this.keyOf(item) === key);
        return index !== -1 && this.edit(index, body);
    }
    /**
     * Save the summary and decision for the pending review.
     * @param body - review summary.
     * @param event - review decision.
     * @returns whether saved.
     */
    summarize(body, event) {
        if (this.state.uncertain !== null)
            return false;
        return this.save({ ...this.state, body, event });
    }
    /**
     * Persist the outgoing request before network dispatch.
     * @param request - exact write.
     * @returns whether dispatch may start.
     */
    begin(request) {
        if (this.state.uncertain !== null)
            return false;
        return this.save({ ...this.state, uncertain: request });
    }
    /**
     * Clear the write after a known result or explicit reconciliation.
     * @param submitted - whether a batch review was published.
     * @param url - confirmed publication URL when retaining submitted comments.
     * @returns whether saved.
     */
    finish(submitted, url) {
        if (!submitted)
            return this.save({ ...this.state, uncertain: null });
        const records = url === undefined ? this.state.records : [...this.state.records,
            ...this.state.comments.map(item => ({ kind: 'published', selection: item, url }))];
        return this.save({ ...EMPTY_REVIEW, records });
    }
    keyOf(selection) {
        let key = this.keys.get(selection);
        if (key === undefined) {
            key = ++this.nextKey;
            this.keys.set(selection, key);
        }
        return key;
    }
    save(state) {
        if (this.closed || this.state.error === 'load')
            return false;
        try {
            const { error: _error, ...value } = state;
            localStorage.setItem(this.key, JSON.stringify(value));
        }
        catch (_error) {
            this.state = { ...this.state, error: 'save' };
            this.emit();
            return false;
        }
        this.state = { ...state, error: null };
        this.emit();
        return true;
    }
    emit() { for (const listener of this.listeners)
        listener(); }
}
/**
 * Compare review identity while allowing records from an older PR head to remain visible.
 * @param left - recorded source.
 * @param right - displayed source.
 * @returns whether the sources name the same PR, or the same local scope and base ref, with the same chosen commits.
 */
export function sameReviewSource(left, right) {
    if (left.commits?.from !== right.commits?.from || left.commits?.to !== right.commits?.to)
        return false;
    return left.kind === 'local' ? right.kind === 'local' && left.scope === right.scope && left.baseRef === right.baseRef
        : right.kind === 'change' && left.url === right.url;
}
//# sourceMappingURL=review-queue.js.map