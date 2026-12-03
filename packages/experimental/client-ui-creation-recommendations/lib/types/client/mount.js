/** Register the personalized page card body and its localized copy. */
import { createElement } from 'react';
import { PageCardBody } from "./Card.js";
import { de, en, es, fr, ja, pt, ru, zh } from "./locales.js";
import { createCreationInfoStore } from "./info-store.js";
/** Services the body registration needs; the shared card plugin provides `actionCards`. */
export const inject = ['locale', 'actionCards'];
/**
 * Register the `create_personalized_page` body for the plugin lifetime.
 * @param ctx - Client plugin context.
 */
export function apply(ctx) {
    const infoDismissed = createCreationInfoStore();
    ctx.effect(() => ctx.locale.register('creationRecommendations', { en, zh, ja, es, fr, de, ru, pt }), 'creation-recommendations: locale');
    ctx.effect(() => ctx.actionCards.register({
        action: 'create_personalized_page', locale: 'creationRecommendations',
        Body: props => createElement(PageCardBody, { ...props, infoDismissed }),
    }), 'creation-recommendations: card body');
}
//# sourceMappingURL=mount.js.map