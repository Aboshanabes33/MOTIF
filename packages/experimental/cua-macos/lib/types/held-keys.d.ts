import type { Context } from '@deepseek-ai/cordis';
import type { CuaBackend } from '@deepseek-ai/dsh-cua';
/**
 * Keep native key ownership until program settlement or its Agent's native connection closes.
 * @param ctx - Provider scope owning the tool execution listener.
 * @returns Directional input handler; each native connection owns cleanup of the runs that use it.
 */
export declare function installHeldKeys(ctx: Context): NonNullable<CuaBackend['sendKeyEvent']>;
//# sourceMappingURL=held-keys.d.ts.map