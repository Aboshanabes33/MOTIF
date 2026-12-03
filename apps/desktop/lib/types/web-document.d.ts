/**
 * Read an application-owned static asset; the index waits for asynchronous Host injections.
 * @param request - Local application request.
 * @param root - Packaged Web dist directory.
 * @returns Static response, or a missing/invalid path response.
 */
export declare function serveWebDocument(request: Request, root: string): Promise<Response>;
/** Cookie store operations used to remove legacy Host authentication cookies. */
export interface HostCookieStore {
    get(filter: {
        url: string;
    }): Promise<readonly {
        readonly name: string;
    }[]>;
    remove(url: string, name: string): Promise<void>;
}
/**
 * Remove every `dsh-auth-*` cookie that earlier releases left in a cookie store for the Host's hostname.
 * Cookies ignore ports, so cookies from earlier random-port Hosts would otherwise travel with every
 * request to that hostname until they expire.
 * @param cookies - Electron session cookie store.
 * @param url - Host URL; cookies for its hostname on every port are removed.
 */
export declare function removeLegacyHostCookies(cookies: HostCookieStore, url: string): Promise<void>;
/**
 * Forward local application requests to its authenticated Host, preserving streaming and cancellation.
 * Plugin bundle responses lose their `cache-control` for `no-store`: the Host marks them immutable
 * under a revision that changes every launch, so Chromium's disk cache would only accumulate bundles
 * no later launch can reuse.
 * @param request - Request from the application origin.
 * @param host - Owned Host URL.
 * @param cookie - Desktop-private credential carried in the Cookie header for the owned Host.
 * @returns Host response without connection-level headers.
 */
export declare function forwardWebRequest(request: Request, host: string, cookie: string): Promise<Response>;
//# sourceMappingURL=web-document.d.ts.map