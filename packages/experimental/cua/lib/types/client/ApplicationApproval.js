/**
 * Select application access and mouse-control questions; other interactions keep their renderer.
 * @param pending The session's currently elected interaction.
 * @returns Its Computer Use decision, or null for another interaction.
 */
export function selectApplicationApproval(pending) {
    if (pending?.kind !== 'question' || pending.questions.length !== 1)
        return null;
    const item = pending.questions[0];
    if ((item.id !== 'cua-app-access' && item.id !== 'cua-mouse-control') || item.intent?.kind !== 'approval')
        return null;
    return { pending, item, intent: item.intent };
}
/**
 * Render the shared approval card without creating another request or answer lifetime.
 * @param props The existing pending question and renderer bindings.
 * @returns Fixed actions with the provider's original answer labels.
 */
export function ApplicationApproval({ matched: { pending, item, intent }, resolveText, renderFactorySlot, t }) {
    const always = intent.always;
    const answer = (label) => pending.answer({ answers: [{ id: item.id, selected: [label] }] });
    return renderFactorySlot('conversation.approval.card', {
        requestKey: pending.key,
        ...(item.id === 'cua-app-access' ? { warning: { label: t('approvalRisks'), title: t('approvalRiskTitle'), detail: t('approvalRiskNotice') } } : {}),
        title: intent.display === undefined ? item.question : resolveText(intent.display.question),
        ...(item.detail === undefined ? {} : {
            description: intent.display?.detail === undefined ? item.detail : resolveText(intent.display.detail),
        }),
        ...(intent.subject === undefined ? {} : { subject: intent.subject }),
        allowLabel: intent.display?.approve === undefined ? intent.approve : resolveText(intent.display.approve),
        canAnswer: () => pending.snapshot().channel !== 'none' && !pending.snapshot().closed,
        onAllow: () => answer(intent.approve),
        onReject: () => answer(intent.reject),
        ...(always === undefined ? {} : { onAlways: () => answer(always) }),
    });
}
//# sourceMappingURL=ApplicationApproval.js.map