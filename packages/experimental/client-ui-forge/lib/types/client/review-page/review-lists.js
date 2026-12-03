/**
 * What the review page's list column shows from the Host's list frames: one section per list with its items and the
 * text they are searched by, the hint each item carries, the repositories the lists name, and the failure each section reports.
 */
import { toneOf } from "../status.js";
/** The lists in the order the page shows them. */
export const REVIEW_FILTERS = ['review-requested', 'authored', 'involved'];
/**
 * Build the list sections from one frame.
 * @param frame - the latest frame, or undefined before the first.
 * @param directOnly - whether the review-requested list leaves out requests made only of one of the user's teams.
 * @returns one section per list some host offers, in page order, each with every item most recently updated first.
 */
export function reviewSections(frame, directOnly) {
    if (frame === undefined)
        return [];
    const sections = [];
    for (const filter of REVIEW_FILTERS) {
        const lists = frame.hosts.flatMap((host) => {
            const list = host.lists[filter];
            return list === undefined ? [] : [{ host, list }];
        });
        if (lists.length === 0)
            continue;
        let items = null;
        let total = 0;
        let truncated = false;
        let failure = null;
        for (const { host, list } of lists) {
            if (list.failure !== null && failure === null)
                failure = { host: host.host, forge: host.forge, failure: list.failure };
            if (list.items === null)
                continue;
            total += list.total;
            truncated ||= list.total > list.items.length;
            items ??= [];
            for (const summary of list.items) {
                if (filter === 'review-requested' && directOnly && summary.viewerRequest !== null && summary.viewerRequest.team !== null)
                    continue;
                items.push({ summary, forge: host.forge, host: host.host });
            }
        }
        items?.sort((left, right) => Date.parse(right.summary.updatedAt) - Date.parse(left.summary.updatedAt));
        sections.push({ filter, items, total, truncated, failure });
    }
    return sections;
}
/**
 * The text a listed change request is searched by under the client search rule: its title, number, repository, and
 * author each match as a substring or a word-start fuzzy subsequence.
 * @param item - the listed change request.
 * @returns the search keys.
 */
export function reviewSearchKeys(item) {
    const { repository, number } = item.summary.ref;
    return { fuzzy: [item.summary.title, `#${number}`, `${repository.owner}/${repository.name}`, item.summary.author?.login] };
}
/**
 * List the repositories the lists name, by owner then name.
 * @param frame - the latest frame, or undefined before the first.
 * @returns distinct repositories.
 */
export function reviewRepositories(frame) {
    return mergeRepositories((frame?.hosts ?? []).flatMap(host => Object.values(host.lists).flatMap(list => (list.items ?? []).map(item => item.ref.repository))));
}
/**
 * Whether a frame holds every list of every host from a settled read, so the repositories it names are all the lists
 * name.
 * @param frame - the latest frame, or undefined before the first.
 * @returns true once no read is in flight and no list is unread or failed.
 */
export function reviewListsComplete(frame) {
    return frame !== undefined && !frame.reading
        && frame.hosts.every(host => Object.values(host.lists).every(list => list.items !== null && list.failure === null));
}
/**
 * Merge repositories into one list without duplicates, by owner then name.
 * @param groups - lists of repositories.
 * @returns the distinct repositories, sorted as {@link reviewRepositories} sorts.
 */
export function mergeRepositories(...groups) {
    const seen = new Map();
    for (const { owner, name } of groups.flat())
        seen.set(`${owner}/${name}`.toLowerCase(), { owner, name });
    return [...seen.values()].sort((left, right) => `${left.owner}/${left.name}`.localeCompare(`${right.owner}/${right.name}`));
}
/**
 * Pick the one hint an item shows, most urgent first: the user requested changes and a review is asked again, a review
 * asked of one of the user's teams, the user approved the latest commit, a draft, and on the user's own change
 * requests the review decision.
 * @param summary - the item.
 * @param filter - the list the item shows in.
 * @returns the hint, or undefined without one.
 */
export function reviewHint(summary, filter) {
    const { viewerReview, viewerRequest } = summary;
    if (viewerReview?.verdict === 'changes-requested' && viewerRequest !== null) {
        return { key: 'reviewPage.hint.rerequested', params: {}, tone: 'error' };
    }
    if (viewerRequest !== null && viewerRequest.team !== null) {
        return { key: 'reviewPage.hint.team', params: { team: viewerRequest.team }, tone: undefined };
    }
    if (viewerReview?.verdict === 'approved' && viewerReview.reviewedSha === summary.headSha) {
        return { key: 'reviewPage.hint.approvedByYou', params: {}, tone: 'success' };
    }
    if (summary.draft)
        return { key: 'change.state.draft', params: {}, tone: undefined };
    if (filter !== 'authored')
        return undefined;
    if (summary.reviewDecision === 'changes-requested')
        return { key: 'reviewPage.hint.changesRequested', params: {}, tone: 'error' };
    if (summary.reviewDecision === 'approved')
        return { key: 'reviewPage.hint.approved', params: {}, tone: 'success' };
    return undefined;
}
/**
 * The tone of a listed change request, which is open, as its glyph draws it.
 * @param summary - the item.
 * @returns the tone.
 */
export function summaryTone(summary) {
    return toneOf({ state: 'open', draft: summary.draft, checksRollup: summary.checksRollup, reviewDecision: summary.reviewDecision,
        mergeability: 'unknown' });
}
/**
 * Read the search text as a change request URL to open directly.
 * @param query - search text.
 * @returns the URL, or undefined when the text is not one absolute HTTP(S) URL.
 */
export function pastedUrl(query) {
    const text = query.trim();
    if (!/^https?:\/\/\S+$/i.test(text))
        return undefined;
    try {
        return new URL(text).href;
    }
    catch (error) {
        void error; // Text that only looks like a URL is searched for instead.
        return undefined;
    }
}
/** An HTML image tag with its source in double or single quotes. */
const HTML_IMAGE = /<img\b[^>]*?\bsrc\s*=\s*(["'])([\s\S]*?)\1[^>]*>/gi;
/**
 * Prepare a change request description for Markdown rendering: an HTML image becomes a Markdown image, which the
 * renderer shows while it drops other HTML, and each attachment address the host signed is replaced by its signed URL.
 * @param body - the description as written.
 * @param images - signed URL of each attachment address.
 * @returns the Markdown to render.
 */
export function descriptionMarkdown(body, images) {
    const markdown = body.replace(HTML_IMAGE, (tag, _quote, source) => {
        const alt = /\balt\s*=\s*(?:"([^"]*)"|'([^']*)')/i.exec(tag);
        const text = (alt?.[1] ?? alt?.[2] ?? '').replace(/[[\]]/g, '');
        return `![${text}](${source})`;
    });
    let replaced = markdown;
    for (const [address, signed] of Object.entries(images))
        replaced = replaced.split(address).join(signed);
    return replaced;
}
//# sourceMappingURL=review-lists.js.map