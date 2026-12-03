/** Host-only decoding of native window observations before tool results reach a caller. */
import { z } from 'zod';
import { NativeError } from "./native-client.js";
import { StateResult, WindowsResult } from "./protocol.js";
const NativeWindows = WindowsResult.element.extend({ cacheOnly: z.literal(true).optional() }).array();
const NativeState = StateResult.extend({ windows: NativeWindows });
/**
 * Keep geometry for every live window but return only discovered or explicitly selected windows.
 * @param request - Authorized observation and its expected app/window identity.
 * @param result - Untrusted native reply, including any cache-only records.
 * @param coordinates - The calling Agent's screenshot and coordinate cache.
 * @returns Public observation with private fields removed.
 */
export function observeNativeWindows(request, result, coordinates) {
    const appHandle = request.params.appHandle;
    function observe(windows, selected) {
        coordinates.observe(appHandle, windows, selected);
        return windows.flatMap(({ cacheOnly, ...window }) => !cacheOnly || window.windowId === selected ? [window] : []);
    }
    if (request.method === 'listWindows')
        return observe(NativeWindows.parse(result));
    const state = NativeState.parse(result);
    if (state.appHandle !== appHandle || state.windowId !== (request.params.windowId ?? null)) {
        throw new NativeError('NATIVE_PROTOCOL', 'Native observation belongs to another application or window');
    }
    return { ...state, windows: observe(state.windows, request.params.windowId) };
}
//# sourceMappingURL=native-observation.js.map