/** A React hook that reads one Host stream, reopening it when its key or attempt changes. */
import { useCallback, useEffect, useState } from 'react';
import { remoteErrorOf } from '@deepseek-ai/dsh-typert-protocol';
/**
 * Read a Host stream while `key` is not null, keeping its latest frame. A new key or a retry closes the open stream and
 * opens another; unmounting closes it.
 * @param open - opens the stream for a key.
 * @param key - identity of the stream to read, or null to read none.
 * @param subscribeReset - subscribes to transport resets, after which the stream opens again.
 * @returns the latest frame, the stop reason, and the retry action.
 */
export function useHostStream(open, key, subscribeReset) {
    const [attempt, setAttempt] = useState(0);
    const [read, setRead] = useState(null);
    const retry = useCallback(() => { setAttempt(value => value + 1); }, []);
    useEffect(() => subscribeReset(retry), [subscribeReset, retry]);
    useEffect(() => {
        if (key === null)
            return;
        const controller = new AbortController();
        const stream = open(key, controller.signal);
        const show = (stopped) => {
            setRead(previous => ({ key, frame: previous?.key === key ? previous.frame : undefined, stopped }));
        };
        show(null);
        void (async () => {
            try {
                for await (const frame of stream) {
                    if (controller.signal.aborted)
                        return;
                    setRead({ key, frame, stopped: null });
                }
                if (controller.signal.aborted)
                    return;
                show(ENDED);
            }
            catch (error) {
                if (controller.signal.aborted)
                    return;
                const failure = remoteErrorOf(error);
                show({ code: failure?.code ?? 'ended', message: failure?.message ?? (error instanceof Error ? error.message : String(error)) });
            }
        })();
        return () => {
            controller.abort();
            stream.dispose();
        };
    }, [open, key, attempt]);
    const current = read !== null && read.key === key ? read : null;
    return { frame: current?.frame, stopped: current?.stopped ?? null, retry };
}
const ENDED = { code: 'ended', message: '' };
//# sourceMappingURL=host-stream.js.map