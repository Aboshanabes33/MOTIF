import { jsx as _jsx, Fragment as _Fragment, jsxs as _jsxs } from "react/jsx-runtime";
/** The card frame below a completed answer (title, folded brief, the kind's body or a dismiss-only fallback) and the hidden card block. */
import { useCallback, useId, useMemo, useState } from 'react';
import { Button } from '@deepseek-ai/dsh-client-ui-primitives';
import css from './Card.module.css';
/** Graphemes drawn about twice as wide as a Latin letter: CJK scripts, CJK punctuation and fullwidth forms. */
const WIDE_GRAPHEME = /^[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}　-〿＀-｠￠-￦]/u;
/** Preview budget in Latin-letter widths, about two card lines at desktop width. */
const FOLD_WIDTH = 260;
/**
 * Fold omitted text without measuring layout; a wide grapheme counts twice so Chinese and English fold near the
 * same line. The full text is never altered.
 * @param props - text and its localized toggle labels.
 * @returns the paragraph and, when text was omitted, its toggle.
 */
export function FoldedText({ text, expandLabel, collapseLabel }) {
    const id = useId();
    const [expanded, setExpanded] = useState(false);
    const preview = useMemo(() => {
        const compact = text.replace(/\s+/g, ' ').trim();
        const characters = Array.from(new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(compact), part => part.segment);
        let width = 0;
        for (const [index, character] of characters.entries()) {
            width += WIDE_GRAPHEME.test(character) ? 2 : 1;
            if (width > FOLD_WIDTH)
                return characters.slice(0, index).join('').trimEnd() + '…';
        }
        return undefined;
    }, [text]);
    return _jsxs(_Fragment, { children: [_jsx("p", { id: id, className: css.text, children: expanded || preview === undefined ? text : preview }), preview !== undefined && _jsx(Button, { variant: "ghost", size: "sm", className: css.toggle, "aria-expanded": expanded, "aria-controls": id, onClick: () => { setExpanded(value => !value); }, children: expanded ? collapseLabel : expandLabel })] });
}
/** The projection admits at most one card per turn; should several exist, the lowest card id is shown. */
function proposalOf(view, turn) {
    let found;
    for (const proposal of Object.values(view?.proposals ?? {})) {
        if (proposal.turn === turn && (found === undefined || proposal.cardId < found.cardId))
            found = proposal;
    }
    return found;
}
function decisionOf(view, cardId) {
    return view !== undefined && Object.hasOwn(view.decisions, cardId) ? view.decisions[cardId] : undefined;
}
/** Language of the answer blocks that offer cards; the Host reads each card from its block. */
export const ACTION_CARD_FENCE = 'action-card';
/**
 * Hide an `action-card` block wherever the Chat flow renders Markdown: its card appears below the turn's final answer.
 * @returns nothing, so the block's JSON is never shown.
 */
export function HiddenCardBlock() {
    return null;
}
/**
 * Place the card admitted in a turn after that turn's final answer, once the turn has ended with one.
 * @param props - Turn location, projection reader, registered bodies and Session-bound actions.
 * @returns the card, or null while the turn is open or when it ended without answer text.
 */
export function ActionCardTail({ turn, useProjection, ...props }) {
    const view = useProjection('actionCards');
    const proposal = proposalOf(view, turn.turn);
    return proposal === undefined || turn.end === undefined || turn.data.get('turn-tail')?.closing == null
        ? null : _jsx(ActionCard, { ...props, proposal: proposal, decision: decisionOf(view, proposal.cardId) });
}
/**
 * Render the frame around one card.
 * @param props - the card, its state, registered bodies and actions.
 * @returns the card section.
 */
export function ActionCard({ proposal, decision, sessionId, act, bind, useBodies, t }) {
    const body = useBodies(bodies => bodies.get(proposal.action));
    const send = useCallback((verb, payload) => act(proposal.cardId, verb, payload), [act, proposal.cardId]);
    const summary = _jsxs(_Fragment, { children: [_jsx("strong", { className: css.title, children: proposal.title }), _jsx(FoldedText, { text: proposal.brief, expandLabel: t('expandBrief'), collapseLabel: t('collapseBrief') })] });
    const fallback = _jsx(FallbackBody, { summary: summary, decision: decision, act: send, t: t });
    // The frame re-renders on a locale change and hands the body a new summary, so the body re-renders with it.
    const content = body === undefined
        ? fallback
        : body.render({ proposal, decision, sessionId, summary, fallback, Folded: FoldedText, act: send }, bind(body.locale));
    return _jsx("section", { className: css.card, "aria-label": proposal.title, "data-action-card": proposal.cardId, "data-action": proposal.action, children: content });
}
/** Phases the fallback can name; other kind phases leave only the summary. */
const NAMED_PHASES = { dismissed: 'dismissed', replaced: 'replaced' };
/** Title, brief and Not now for a card whose kind registered no body in this browser or whose body rejects its `details`. */
function FallbackBody({ summary, decision, act, t }) {
    const [pending, setPending] = useState(false);
    const [error, setError] = useState();
    const phase = decision === undefined || !Object.hasOwn(NAMED_PHASES, decision.phase) ? undefined : NAMED_PHASES[decision.phase];
    const dismiss = async () => {
        setPending(true);
        setError(undefined);
        try {
            const result = await act('dismiss');
            if (result === undefined)
                setError('transport');
            else if (result.status === 'refused' || result.status === 'unconfirmed')
                setError('unavailable');
        }
        catch {
            // A lost reply does not prove failure; replay supplies the durable decision.
            setError('transport');
        }
        finally {
            setPending(false);
        }
    };
    return _jsxs("div", { className: css.body, children: [summary, phase !== undefined && _jsx("p", { role: "status", className: css.status, children: t(phase) }), error !== undefined && _jsx("p", { role: "alert", className: css.status, children: t(error) }), decision === undefined && _jsx("footer", { className: css.footer, children: _jsx(Button, { variant: "ghost", size: "sm", disabled: pending, onClick: () => { void dismiss(); }, children: t('dismiss') }) })] });
}
//# sourceMappingURL=Card.js.map