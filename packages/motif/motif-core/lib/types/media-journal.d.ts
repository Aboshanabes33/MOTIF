export interface MediaRecord {
    id: string;
    state: 'running' | 'cancelling' | 'completed' | 'cancelled' | 'failed' | 'interrupted';
    output?: string | undefined;
}
export declare function saveMediaRecord(root: string, record: MediaRecord): Promise<void>;
export declare function loadMediaRecords(root: string): Promise<MediaRecord[]>;
//# sourceMappingURL=media-journal.d.ts.map