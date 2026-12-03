/**
 * Line annotations of one changes view: every source's annotations merged by path, and where each one shows in a
 * file's lines.
 */
const EMPTY = new Map();
/** Whether two lists hold the same annotations of the same sources at the same versions in the same order. */
function sameList(a, b) {
    return a.length === b.length && a.every((item, index) => {
        const other = b[index];
        return other !== undefined && item.source === other.source && item.annotation.key === other.annotation.key
            && item.annotation.version === other.annotation.version;
    });
}
/**
 * The merged annotations of one view. It observes each registered source while a reader subscribes, starting with
 * the first reader and stopping after the last; a file whose annotations did not change keeps its list, so its section
 * does not draw again.
 */
export class AnnotationView {
    sources;
    target;
    snapshot = EMPTY;
    listeners = new Set();
    /** The followed sources in stacking order, each with its observable for this view and its unsubscribe. */
    followed = [];
    stopSources;
    /**
     * @param sources - the registered sources.
     * @param target - the view's Session and source.
     */
    constructor(sources, target) {
        this.sources = sources;
        this.target = target;
    }
    getSnapshot = () => this.snapshot;
    subscribe = (listener) => {
        this.listeners.add(listener);
        if (this.listeners.size === 1) {
            this.stopSources = this.sources.subscribe(() => { this.sync(); });
            this.sync();
        }
        return () => {
            this.listeners.delete(listener);
            if (this.listeners.size > 0)
                return;
            this.stopSources?.();
            this.stopSources = undefined;
            for (const entry of this.followed)
                entry.stop();
            this.followed = [];
        };
    };
    /** Follow the sources registered now, observing each new one once and releasing each withdrawn one, then merge. */
    sync() {
        const next = this.sources.getSnapshot().map(source => this.followed.find(entry => entry.source === source) ?? this.follow(source));
        for (const entry of this.followed) {
            if (!next.includes(entry))
                entry.stop();
        }
        this.followed = next;
        this.merge();
    }
    follow(source) {
        const values = source.observe(this.target);
        return { source, values, stop: values.subscribe(() => { this.merge(); }) };
    }
    merge() {
        const lists = new Map();
        for (const { source, values } of this.followed) {
            for (const [path, annotations] of values.getSnapshot()) {
                const list = lists.get(path) ?? [];
                for (const annotation of annotations)
                    list.push({ source: source.id, annotation });
                if (list.length > 0)
                    lists.set(path, list);
            }
        }
        let changed = lists.size !== this.snapshot.size;
        const next = new Map();
        for (const [path, list] of lists) {
            const previous = this.snapshot.get(path);
            if (previous !== undefined && sameList(previous, list))
                next.set(path, previous);
            else {
                next.set(path, list);
                changed = true;
            }
        }
        if (!changed)
            return;
        this.snapshot = next;
        for (const listener of [...this.listeners])
            listener();
    }
}
//# sourceMappingURL=annotations.js.map