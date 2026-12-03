import { jsonStringBytesUpTo, jsonValueBytesUpTo, truncateJsonStringBytes } from "./output-json.js";
/** Measure a text entry or an image descriptor against the remaining JSON-byte budget. */
function entryBytes(entry, available) {
    return entry.type === 'text' ? jsonStringBytesUpTo(entry.text, available)
        : jsonValueBytesUpTo({ ...entry, attachment: { ...entry.attachment } }, available);
}
/** One run's combined outer-output ledger; binding values never enter it. */
export class OutputLedger {
    maxBytes;
    bytes = 2; // JSON serialization of the empty output array: []
    entries = 0;
    truncated = false;
    constructor(maxBytes) {
        this.maxBytes = maxBytes;
    }
    /** Admit one ordered text or image entry against the combined output budget. */
    admit(entry, sink) {
        if (this.truncated)
            return false;
        const separatorBytes = this.entries > 0 ? 1 : 0;
        const remaining = this.maxBytes - this.bytes - separatorBytes;
        const bytes = entryBytes(entry, remaining);
        if (bytes === undefined) {
            this.truncated = true;
            if (entry.type === 'text') {
                const prefix = truncateJsonStringBytes(entry.text, remaining);
                if (prefix.length > 0)
                    sink.push({ type: 'text', text: prefix });
            }
            return false;
        }
        this.bytes += bytes + separatorBytes;
        this.entries += 1;
        sink.push(entry);
        return true;
    }
    /** Finalize a successful absent-or-JSON completion against the combined cap. */
    success(output, value) {
        const valueBytes = value === undefined ? 0 : jsonValueBytesUpTo(value, this.maxBytes - 2);
        if (valueBytes === undefined)
            return this.failure(output, { kind: 'output-limit', message: `completion value exceeded ${this.maxBytes} bytes` });
        return { ...this.retain(output, valueBytes), ...value !== undefined ? { value } : {} };
    }
    /** Prioritize the terminal diagnostic without changing its failure kind. */
    failure(output, error) {
        const message = truncateJsonStringBytes(error.message, this.maxBytes - 2);
        if (message !== error.message)
            this.truncated = true;
        return { ...this.retain(output, Buffer.byteLength(JSON.stringify(message))), error: { ...error, message } };
    }
    /** Keep an ordered prefix after reserving bytes for the completion or diagnostic. */
    retain(output, terminalBytes) {
        const retained = [];
        const ledger = new OutputLedger(this.maxBytes - terminalBytes);
        for (const entry of output) {
            if (!ledger.admit(entry, retained))
                break;
        }
        this.truncated ||= ledger.truncated;
        return { output: retained, ...this.truncated ? { outputTruncated: true } : {} };
    }
}
//# sourceMappingURL=output-ledger.js.map