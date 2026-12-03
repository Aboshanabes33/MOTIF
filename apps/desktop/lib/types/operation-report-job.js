/** Worker lifetime for an auxiliary report; completion includes worker exit. */
import { Worker } from 'node:worker_threads';
/**
 * Collect history, request cooperative cancellation, then force termination if cleanup exceeds its budget.
 * @param input - Bounded collection request for an existing basic report.
 * @param options - Total deadline and the cleanup window reserved within it.
 * @param signal - Application shutdown or recovery cancellation; an already-aborted signal prevents startup.
 * @returns Append outcome only after Worker exit; cancellation or termination requests alone do not confirm exit.
 */
export async function runOperationReportJob(input, options, signal) {
    const { timeoutMs, cancellationGraceMs } = options;
    if (!Number.isSafeInteger(timeoutMs) || !Number.isSafeInteger(cancellationGraceMs)
        || cancellationGraceMs < 1 || timeoutMs <= cancellationGraceMs)
        throw new RangeError('Invalid operation report deadlines');
    if (signal.aborted)
        return { appended: false, timedOut: false, cancelled: true };
    const terminationDeadline = performance.now() + timeoutMs;
    let worker;
    try {
        worker = new Worker(new URL('./operation-report-worker.js', import.meta.url), {
            workerData: input,
            resourceLimits: {
                maxOldGenerationSizeMb: 32,
                maxYoungGenerationSizeMb: 8,
                stackSizeMb: 2,
            },
        });
    }
    catch (_error) {
        return { appended: false, timedOut: false, cancelled: false };
    }
    return new Promise((resolve) => {
        let appended = false;
        let failed = false;
        let timedOut = false;
        let cancelled = false;
        let terminationTimer;
        const terminateWorker = () => {
            void worker.terminate().catch(() => {
                failed = true;
            });
        };
        const requestCancellation = () => {
            if (cancelled)
                return;
            cancelled = true;
            clearTimeout(collectionTimer);
            try {
                worker.postMessage('cancel');
            }
            catch (_error) {
                failed = true;
            }
            terminationTimer = setTimeout(terminateWorker, Math.max(0, Math.min(cancellationGraceMs, terminationDeadline - performance.now())));
        };
        const collectionTimer = setTimeout(() => {
            timedOut = true;
            requestCancellation();
        }, Math.max(0, terminationDeadline - performance.now() - cancellationGraceMs));
        signal.addEventListener('abort', requestCancellation, { once: true });
        worker.on('message', (message) => {
            appended = message === true;
        });
        worker.once('error', () => {
            failed = true;
        });
        worker.once('exit', (code) => {
            clearTimeout(collectionTimer);
            clearTimeout(terminationTimer);
            signal.removeEventListener('abort', requestCancellation);
            resolve({ appended: appended && code === 0 && !failed && !cancelled, timedOut, cancelled });
        });
        if (signal.aborted)
            requestCancellation();
    });
}
//# sourceMappingURL=operation-report-job.js.map