/** Notices that report the outcome of an action on a change request, shared by the Session panel and the review page. */
/**
 * Create the reporter of action outcomes. An action whose outcome the code host did not confirm asks the reader to
 * check the change request there.
 * @param notices - the notice store.
 * @param nameOf - how notices name a change request.
 * @returns the reporter.
 */
export function actionReporter(notices, nameOf) {
    return (entry, result, keys, params = {}) => {
        const name = nameOf(entry);
        if (result.ok)
            notices.report(keys.done, { tone: 'success', params: { name, ...params } });
        else if (keys.stale !== undefined && result.error.code === 'forgePanel/stale-head')
            notices.report(keys.stale, { params: { name } });
        else if (result.error.code === 'forgePanel/action-unknown')
            notices.report('toast.actionUnknown', { params: { name } });
        else
            notices.report(keys.failed, { params: { message: result.error.message } });
    };
}
//# sourceMappingURL=action-notices.js.map