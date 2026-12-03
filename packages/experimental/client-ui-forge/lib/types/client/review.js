/** Frozen line selections shared by the diff UI, composer references, and review submission. */
/**
 * Capture a range only when both endpoints belong to the same displayed hunk.
 * @param file - loaded diff file.
 * @param side - selected side.
 * @param from - first gesture endpoint.
 * @param to - current gesture endpoint.
 * @returns a frozen selection, or undefined for unchanged gaps or cross-hunk ranges.
 */
export function selectReviewLines(file, side, from, to) {
    const startLine = Math.min(from, to);
    const endLine = Math.max(from, to);
    const hunk = file.hunks.find((item) => {
        const start = side === 'L' ? item.oldStart : item.newStart;
        const count = side === 'L' ? item.oldLines : item.newLines;
        return startLine >= start && endLine < start + count;
    });
    if (hunk === undefined)
        return undefined;
    const oldStart = hunk.oldLines === 0 ? hunk.oldStart - 1 : hunk.oldStart;
    const newStart = hunk.newLines === 0 ? hunk.newStart - 1 : hunk.newStart;
    return {
        path: file.path, side, startLine, endLine, body: '',
        hunk: [`@@ -${oldStart},${hunk.oldLines} +${newStart},${hunk.newLines} @@`, ...hunk.lines].join('\n'),
    };
}
/**
 * Name a comment's side and lines, such as `R12` or `L3–5`.
 * @param comment - the commented range.
 * @returns the range label shown beside comments and in composer quotes.
 */
export function reviewRange(comment) {
    return `${comment.side}${comment.startLine}${comment.endLine === comment.startLine ? '' : `–${comment.endLine}`}`;
}
/**
 * Describe a composer quote of a comment by its file, range, and text instead of the whole message reference.
 * @param comment - the quoted comment.
 * @returns the composer's display of the quote.
 */
export function reviewQuoteSummary(comment) {
    const range = reviewRange(comment);
    return { label: `${comment.path.slice(comment.path.lastIndexOf('/') + 1)} ${range}`, title: comment.path, detail: range, body: comment.body };
}
/**
 * Format a frozen reference for the ordinary, logged user message.
 * @param selection - source, range, displayed patch, and user comment.
 * @param index - one-based reference number in the composer.
 * @returns Markdown content for an atomic composer quote.
 */
export function formatReviewComment(selection, index) {
    const { source, comment } = selection;
    const range = comment.startLine === comment.endLine ? String(comment.startLine) : `${comment.startLine}-${comment.endLine}`;
    // A longer fence keeps code containing Markdown fences inside the quoted hunk.
    const fence = '`'.repeat(Math.max(3, ...Array.from(comment.hunk.matchAll(/`+/g), match => match[0].length + 1)));
    const commits = source.commits === null ? ''
        : `\nCommits: ${source.commits.from === source.commits.to ? source.commits.from : `${source.commits.from}^..${source.commits.to}`}`;
    const origin = source.kind === 'change' ? `Source: ${source.url}\nCommit: ${source.headSha}${commits}`
        : `Source: Local (${source.scope})${source.base === null ? '' : `\nBase: ${source.base}`}${commits}`;
    return `## User Comment ${index}\nFile: ${comment.path}\nSide: ${comment.side}\nLines: ${range}\n${origin}\nDiff hunk:\n${fence}diff\n${comment.hunk}\n${fence}\nComment:\n${comment.body}`;
}
/**
 * Check whether the current diff still contains the captured range and hunk.
 * @param selection - saved comment source and patch.
 * @param source - currently displayed review source.
 * @param file - current diff file.
 * @returns whether an inline record can retain its original line placement.
 */
export function reviewMatches(selection, source, file) {
    if (selection.source.kind === 'change' && (source.kind !== 'change' || source.headSha !== selection.source.headSha))
        return false;
    const comment = selection.comment;
    return selectReviewLines(file, comment.side, comment.startLine, comment.endLine)?.hunk === comment.hunk;
}
/** The quote copy of the right-sidebar changes tab, which quotes into the Session's input. */
export const INPUT_QUOTE_COPY = { add: 'review.addToInput', added: 'review.quoted', failed: 'review.inputFailed' };
/**
 * Run a quote action and report its outcome once it settles; a rejected quote counts as refused.
 * @param result - whether the quote was accepted, now or once it settles.
 * @param done - receives the outcome.
 */
export function settleQuote(result, done) {
    if (typeof result === 'boolean') {
        done(result);
        return;
    }
    void result.then(done, () => { done(false); });
}
//# sourceMappingURL=review.js.map