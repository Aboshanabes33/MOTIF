/** Environment removals preserve the shared credential policy across OAR's overlay API. */
import { scrubbedParentEnv } from '@deepseek-ai/dsh-subprocess';
/**
 * Translate the shared scrub into OAR's inherited-environment overlay.
 * @param extra - explicit deployment entries; null removes an inherited value.
 * @returns only scrub removals, changed proxy values, and explicit settings, preserving native removals.
 */
export function oarEnvironment(extra) {
    const scrubbed = scrubbedParentEnv();
    const overlay = {};
    for (const key of Object.keys(process.env)) {
        if (!Object.hasOwn(scrubbed, key))
            overlay[key] = null;
    }
    for (const [key, value] of Object.entries(scrubbed)) {
        if (process.env[key] !== value)
            overlay[key] = value;
    }
    return { ...overlay, ...extra };
}
//# sourceMappingURL=environment.js.map