/**
 * Change request patches kept in memory with the repository attributes read beside them, so the changes view reads
 * neither from the code host again while a change request keeps its head commit and base branch.
 */
import { Buffer } from 'node:buffer';
/**
 * One patch per change request, bounded by the total UTF-8 size of the kept
 * patches and their attributes; the least recently read patch leaves first.
 */
export class PatchCache {
    maxBytes;
    entries = new Map();
    bytes = 0;
    /** @param maxBytes - most UTF-8 bytes kept together; a larger patch is not kept. */
    constructor(maxBytes) {
        this.maxBytes = maxBytes;
    }
    /**
     * Read the patch kept for a change request at a version, marking it the most recently read.
     * @param key - the change request.
     * @param version - head commit and base branch the reader needs.
     * @returns the patch and its attributes, or undefined when none is kept at that version.
     */
    get(key, version) {
        const entry = this.entries.get(key);
        if (entry?.version !== version)
            return undefined;
        this.entries.delete(key);
        this.entries.set(key, entry);
        return entry.value;
    }
    /**
     * Keep a patch in place of the change request's earlier one, then drop the
     * least recently read patches until the rest fit within `maxBytes`.
     * @param key - the change request.
     * @param version - head commit and base branch the patch was read at.
     * @param value - the patch and its attributes.
     */
    set(key, version, value) {
        this.remove(key);
        const bytes = Buffer.byteLength(value.patch) + Buffer.byteLength(value.attributes);
        if (bytes > this.maxBytes)
            return;
        this.entries.set(key, { version, value, bytes });
        this.bytes += bytes;
        for (const oldest of this.entries.keys()) {
            if (this.bytes <= this.maxBytes)
                break;
            this.remove(oldest);
        }
    }
    remove(key) {
        const entry = this.entries.get(key);
        if (entry === undefined)
            return;
        this.entries.delete(key);
        this.bytes -= entry.bytes;
    }
}
//# sourceMappingURL=patch-cache.js.map