/** Copy of one changes view that names the change request's code host and what the host calls a change request. */
import { useMemo } from 'react';
/**
 * Give every string of a changes view the code host's name as `forge` and its word for a change request as `noun`.
 * Without a provider for the change request, `forge` is the host name of its URL and `noun` the pull request word,
 * which only appears beside the read failures such a view shows.
 * @param translate - forge panel copy.
 * @param url - web URL of the change request, or null for local changes.
 * @param forge - how the change request's provider names itself, or null without one.
 * @returns copy with both parameters, and the parameters.
 */
export function useForgeCopy(translate, url, forge) {
    const label = forge?.label ?? (url === null ? '' : hostOf(url));
    const noun = translate(forge?.changeRequestNoun === 'merge-request' ? 'noun.mergeRequest' : 'noun.pullRequest');
    return useMemo(() => {
        const host = { forge: label, noun };
        return { t: (key, params) => translate(key, { ...host, ...params }), host };
    }, [translate, label, noun]);
}
/**
 * Read the host name of a web URL.
 * @param url - web URL.
 * @returns the host as written, or the whole URL when it names none.
 */
function hostOf(url) {
    return /^[a-z][a-z\d+.-]*:\/\/([^/?#]+)/i.exec(url)?.[1] ?? url;
}
//# sourceMappingURL=forge-copy.js.map