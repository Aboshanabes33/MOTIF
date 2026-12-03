/** Safe diagnostic ownership: no raw error text, content or local paths leave this boundary. */
export type ErrorOperation = 'startup' | 'brand-read' | 'brand-create' | 'connection-probe' | 'relay-send' | 'media-render';
export type ErrorCode = 'failed' | 'timeout' | 'cancelled' | 'unavailable' | 'invalid';
export interface SafeErrorEvent {
    message: 'MOTIF operation failed';
    level: 'error';
    tags: {
        operation: ErrorOperation;
        code: ErrorCode;
        runtime: 'host' | 'renderer';
        environment: 'production' | 'development';
    };
    release?: string;
}
export interface MonitoringSink {
    captureEvent(event: SafeErrorEvent): unknown;
}
/** Rebuild from a closed schema. Do not try to scrub arbitrary unknown event fields. */
export declare function safeErrorEvent(input: unknown): SafeErrorEvent | null;
export declare class MotifErrorMonitoring {
    private readonly sink;
    private readonly config;
    private readonly seen;
    private closed;
    constructor(sink: MonitoringSink | undefined, config: {
        dsn?: string;
        enabled: boolean;
        release?: string;
        runtime: 'host' | 'renderer';
        environment: 'production' | 'development';
    });
    get enabled(): boolean;
    /** Stop accepting captures before SDK shutdown begins. */
    dispose(): void;
    /** Owner captures once. Forwarded errors must retain the same object locally or pass an explicit ownership flag. */
    capture(error: unknown, operation: ErrorOperation, code?: ErrorCode, owner?: boolean): void;
}
//# sourceMappingURL=error-monitoring.d.ts.map