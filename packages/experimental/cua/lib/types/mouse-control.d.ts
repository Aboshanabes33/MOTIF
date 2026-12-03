/** Session approval for explicit system mouse input, shared by capable CUA providers. */
import type { Context } from '@deepseek-ai/cordis';
import type { Agent } from '@deepseek-ai/dsh-agent';
import { type NativeClient } from './native-client.ts';
/** Access is scoped to the live Session and never grants application access. */
export declare class MouseControl {
    private readonly ctx;
    private readonly requireApproval;
    private readonly decisions;
    private readonly pressed;
    constructor(ctx: Context, requireApproval: boolean);
    /**
     * Arm turn-end cleanup before posting; cancellation can hide an already dispatched press.
     * @param agent Owner of the current turn.
     * @param client Connection that owns and can release the native button.
     */
    trackPress(agent: Agent, client: NativeClient): void;
    /**
     * Select the per-call route and any approval required before dispatch.
     * @param agent Agent owning the live Session.
     * @param requested Whether the caller explicitly requested system mouse input.
     * @returns Native pointer mode and an optional preparation that must succeed before input.
     */
    resolve(agent: Agent, requested: boolean): {
        useSystemPointer: boolean;
        prepare?: (signal: AbortSignal) => Promise<void>;
    };
    private approve;
}
//# sourceMappingURL=mouse-control.d.ts.map