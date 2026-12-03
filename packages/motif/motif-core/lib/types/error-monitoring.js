const OPERATIONS = new Set(['startup', 'brand-read', 'brand-create', 'connection-probe', 'relay-send', 'media-render']);
const CODES = new Set(['failed', 'timeout', 'cancelled', 'unavailable', 'invalid']);
/** Rebuild from a closed schema. Do not try to scrub arbitrary unknown event fields. */
export function safeErrorEvent(input) {
    if (!input || typeof input !== 'object')
        return null;
    const row = input, tags = row.tags;
    if (!tags || !OPERATIONS.has(String(tags.operation)) || !CODES.has(String(tags.code)))
        return null;
    if (!['host', 'renderer'].includes(String(tags.runtime)) || !['production', 'development'].includes(String(tags.environment)))
        return null;
    const release = typeof row.release === 'string' && /^\d+\.\d+\.\d+(?:[-+][a-zA-Z0-9.-]+)?$/.test(row.release) ? row.release : undefined;
    return { message: 'MOTIF operation failed', level: 'error', tags: { operation: tags.operation, code: tags.code, runtime: tags.runtime, environment: tags.environment }, ...release ? { release } : {} };
}
export class MotifErrorMonitoring {
    sink;
    config;
    seen = new WeakSet();
    closed = false;
    constructor(sink, config) {
        this.sink = sink;
        this.config = config;
    }
    get enabled() { return !this.closed && !!this.sink && !!this.config.dsn && this.config.enabled && this.config.environment === 'production'; }
    /** Stop accepting captures before SDK shutdown begins. */
    dispose() { this.closed = true; }
    /** Owner captures once. Forwarded errors must retain the same object locally or pass an explicit ownership flag. */
    capture(error, operation, code = 'failed', owner = true) {
        if (!this.enabled || !owner || code === 'cancelled')
            return;
        if (typeof error === 'object' && error !== null) {
            if (this.seen.has(error))
                return;
            this.seen.add(error);
        }
        const event = safeErrorEvent({
            tags: { operation, code, runtime: this.config.runtime, environment: this.config.environment },
            release: this.config.release,
        });
        if (!event)
            return;
        try {
            this.sink?.captureEvent(event);
        }
        catch { /* Monitoring must never interrupt the app. */ }
    }
}
//# sourceMappingURL=error-monitoring.js.map