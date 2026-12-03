/** Bounded delivery of management facts to the shell which owns durable diagnostics. */
import type { Context } from '@deepseek-ai/cordis';
import { type PluginOperationRecord, type PluginOperationRunId } from '@deepseek-ai/dsh-plugin-manager/diagnostic';
/**
 * Observe manager operations after Host startup, with bounded concurrent IPC deliveries.
 * @param ctx - Context owning the subscription and its pending deliveries.
 * @param send - IPC transport promise which settles when delivery succeeds or fails.
 * @param maxPending - Maximum number of outstanding deliveries; excess events are counted and omitted.
 * @param runId - Host lifetime identity announced before profile startup.
 */
export declare function installOperationDiagnostics(ctx: Context, send: (record: PluginOperationRecord) => Promise<void>, maxPending: number, runId: PluginOperationRunId): void;
//# sourceMappingURL=operation-diagnostics.d.ts.map