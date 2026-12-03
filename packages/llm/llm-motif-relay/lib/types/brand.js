/**
 * Brand-folder reads for one relay send. Reads happen per send rather than at
 * Session start, so a manual edit inside the Brand folder is part of the very
 * next task text.
 *
 * @module @deepseek-ai/dsh-llm-motif-relay/brand
 */
import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
function isMissing(error) {
    return error instanceof Error && error.code === 'ENOENT';
}
async function readOptionalText(path) {
    try {
        return await readFile(path, 'utf8');
    }
    catch (error) {
        if (isMissing(error))
            return undefined;
        throw error;
    }
}
function acceptedExtension(name, extensions) {
    return extensions.some(extension => name.endsWith(extension));
}
/**
 * Read one Brand folder for a relay task.
 *
 * A missing definition file or timeline directory is a normal fresh Brand and
 * contributes nothing. Any other filesystem failure surfaces as a relay
 * failure instead of a silently thinner task.
 * @param brandRoot - absolute Brand folder path.
 * @param config - definition and timeline file rules.
 * @returns the definition, when present, and the timeline within budget.
 */
export async function readBrandSnapshot(brandRoot, config) {
    const definitionText = await readOptionalText(join(brandRoot, config.brandFile));
    const definition = definitionText === undefined ? undefined : { text: definitionText };
    let names;
    try {
        const entries = await readdir(join(brandRoot, config.timelineDir), { withFileTypes: true });
        names = entries
            .filter(entry => entry.isFile() && acceptedExtension(entry.name, config.timelineExtensions))
            .map(entry => entry.name)
            .sort();
    }
    catch (error) {
        if (isMissing(error))
            return { definition, timelineFiles: [] };
        throw error;
    }
    const timelineFiles = [];
    let budget = config.maxTimelineBytes;
    for (const name of names) {
        if (timelineFiles.length >= config.maxTimelineFiles)
            break;
        const text = await readFile(join(brandRoot, config.timelineDir, name), 'utf8');
        const bytes = Buffer.byteLength(text, 'utf8');
        if (bytes > budget)
            break;
        budget -= bytes;
        timelineFiles.push({ path: `${config.timelineDir}/${name}`, text });
    }
    return { definition, timelineFiles };
}
//# sourceMappingURL=brand.js.map