/** Isolated Host Sentry client. Does not install global handlers or replace local crash reporting. */
import { type NodeOptions } from '@sentry/node';
import { MotifErrorMonitoring, type MonitoringSink } from './error-monitoring.ts';
interface HostMonitoringClient extends MonitoringSink {
    close(timeout?: number): PromiseLike<boolean>;
}
/** Construct only with explicit production configuration; never throw during Host startup. */
export declare function createHostMonitoring(env: Readonly<Record<string, string | undefined>>, create?: (options: NodeOptions) => HostMonitoringClient): {
    monitoring: MotifErrorMonitoring;
    close(): Promise<void>;
};
export {};
//# sourceMappingURL=sentry.d.ts.map