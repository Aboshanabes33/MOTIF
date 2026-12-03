import { jsx as _jsx } from "react/jsx-runtime";
/**
 * The viewer composer's model seat: the Session's model and reasoning effort, stated and not selectable.
 *
 * The served page renders the owner's Session, so the model it runs on and the reasoning effort it
 * asks for are facts about that Session rather than choices for the reader. This seat fills the
 * composer's own model position — where a DSH user looks for it — with that model's name, or its id
 * before the catalog arrives, and with the effort the next request would use. It renders through
 * {@link ViewerSeat}, whose `readOnly` switch is what keeps it a label.
 *
 * @module @deepseek-ai/dsh-experimental-liveshare/src/client/viewer-model
 */
import { useEffect, useState, useSyncExternalStore } from 'react';
import { NS } from "./locales.js";
import { ViewerSeat, VIEWER_SEAT_PRIORITY } from "./viewer-seat.js";
export const name = 'liveshare-viewer-model';
/** Composer slot registry, the Session list, and the Remote face the model catalog comes from. */
export const inject = ['slots', 'sessions', 'remote', 'remote.session'];
/**
 * Index the catalog's own names.
 * @param groups - Provider groups the Host reported.
 * @returns Display names by route, and effort names by route and effort id.
 */
function catalogNames(groups) {
    const models = new Map();
    const efforts = new Map();
    for (const group of groups) {
        for (const model of group.models) {
            const route = `${group.id}/${model.id}`;
            models.set(route, model.name);
            if (model.reasoning !== undefined) {
                efforts.set(route, new Map(model.reasoning.efforts.map(level => [level.id, level.name])));
            }
        }
    }
    return { models, efforts };
}
/** Reasoning metadata by route, read to resolve the effort the Session would use. */
function catalogReasoning(groups) {
    const reasoning = new Map();
    for (const group of groups) {
        for (const model of group.models) {
            if (model.reasoning !== undefined)
                reasoning.set(`${group.id}/${model.id}`, model.reasoning);
        }
    }
    return reasoning;
}
/**
 * The effort this seat states, in the reader's words.
 *
 * The Session's own selection wins, and a Session that has not chosen one shows the route's
 * provider default — the same answer the owner's own selector shows for the next request. A route
 * with no reasoning metadata, and one whose catalog entry carries no matching level, states the raw
 * effort id rather than inventing a label; a Session that states no effort at all states none.
 * @param model - The route the Session would use.
 * @param names - Effort names indexed from the catalog.
 * @param reasoning - Reasoning metadata indexed from the catalog.
 * @returns The effort's label, or undefined when nothing states an effort.
 */
function effortLabel(model, names, reasoning) {
    const route = `${model.provider}/${model.model}`;
    const effort = model.reasoningEffort ?? reasoning.get(route)?.defaultEffort;
    if (effort === undefined)
        return undefined;
    return names.efforts.get(route)?.get(effort) ?? effort;
}
/**
 * Render the model and reasoning effort this Session runs on.
 * @param props - the Session's selection fold, the catalog reader, and the framework-injected
 *   translate seat.
 * @returns the seat, or nothing until the Session states a model.
 */
export function ViewerModelSeat({ selection, catalog, t }) {
    const fold = useSyncExternalStore(listener => selection?.subscribe(listener) ?? (() => { }), () => selection?.getSnapshot());
    const [names, setNames] = useState();
    const [reasoning, setReasoning] = useState();
    const [fallback, setFallback] = useState();
    useEffect(() => {
        let cancelled = false;
        void catalog()
            .then((value) => {
            if (cancelled || value === undefined)
                return;
            setNames(catalogNames(value.groups));
            setReasoning(catalogReasoning(value.groups));
            setFallback(value.default);
        })
            .catch(() => { });
        return () => { cancelled = true; };
    }, [catalog]);
    // The Session's own selection wins; the Host's default speaks for a Session that has not chosen
    // one yet, which is the same answer the owner's own selector shows.
    const model = fold?.next ?? fallback;
    if (model === undefined)
        return null;
    const route = `${model.provider}/${model.model}`;
    const effort = names === undefined || reasoning === undefined
        ? model.reasoningEffort
        : effortLabel(model, names, reasoning);
    return (_jsx(ViewerSeat, { kind: "model", value: [names?.models.get(route) ?? model.model, effort].filter(part => part !== undefined).join(' · '), title: t('viewer.model.title'), note: t('viewer.model.locked'), readOnly: true }));
}
/**
 * Fill the composer's model seat with the Session's model.
 * @param ctx - the viewer page's root context.
 */
export function apply(ctx) {
    ctx.inject(['slots', 'sessions', 'remote', 'remote.session'], (scope) => {
        scope.slots.inject('conversation.input.model', () => scope.slots.register({
            name: 'conversation.input.model',
            priority: VIEWER_SEAT_PRIORITY,
            locale: NS,
            inject: (sessionId) => ({
                selection: scope.sessions.binding(sessionId)?.session.projections.faceOf('modelSelection'),
                catalog: async () => {
                    const response = await scope.remote.session.modelCatalog();
                    return response.ok ? { default: response.value.default, groups: response.value.groups } : undefined;
                },
            }),
        }, ViewerModelSeat));
    });
}
//# sourceMappingURL=viewer-model.js.map