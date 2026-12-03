/** Single-owner HTTP carrier. Authentication is supplied by webServer; never a standalone listener. */
import type { IncomingMessage, ServerResponse } from 'node:http';
import type { PeerScope } from '@deepseek-ai/dsh-typert-protocol';
import type { MediaTools, ProcessRunner } from './media-pipeline.ts';
export interface MediaCarrierOptions {
    root: string;
    tools: MediaTools;
    run: ProcessRunner;
    /** Explicit verification gate, not inferred from binary presence. */
    verified: boolean;
    /** Separate boundary: rendering verification never authorizes unrestricted native proposal execution. */
    proposalVerified?: boolean;
}
/** Peer-aware handler and owned job lifetime, mounted only by trusted Host composition. */
export declare class MediaHttpCarrier {
    private readonly options;
    private readonly proposals;
    private readonly workspace;
    private readonly jobs;
    private readonly records;
    private readonly recovered;
    private readonly settling;
    private uploading;
    private starting;
    private readonly stop;
    constructor(options: MediaCarrierOptions);
    close(): Promise<void>;
    private recover;
    /** All paths are owner-only, no anonymous/output capability URLs or caller-selected filesystem paths. */
    handle(req: IncomingMessage, res: ServerResponse, peer?: PeerScope): Promise<void>;
}
/** One bounded HTTP byte range, including suffix requests. Multi-range requests are refused. */
export declare function parseMediaRange(header: string | undefined, size: number): {
    start: number;
    end: number;
} | null | undefined;
//# sourceMappingURL=media-http.d.ts.map