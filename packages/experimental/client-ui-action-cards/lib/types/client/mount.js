import { ACTION_CARD_FENCE, ActionCardTail, HiddenCardBlock } from "./Card.js";
import { ActionCardRegistry } from "./registry.js";
import { de, en, es, fr, ja, pt, ru, zh } from "./locales.js";
/** Registries available before this plugin mounts its Remote. */
export const inject = ['slots', 'locale', 'remote'];
/**
 * Provide the body registry, then mount the Remote and the UI for the same plugin lifetime.
 * @param ctx - Client plugin context.
 * @param contribution - Generated Remote descriptors supplied by the built entry.
 * @returns disposer removing the UI before the Remote contribution.
 */
export async function mountActionCards(ctx, contribution) {
    // Built at the plugin's top level: kinds register into it from their own apply.
    const registry = new ActionCardRegistry(ctx);
    ctx.reflect.provide('actionCards', registry);
    const unmount = await ctx.remote.$mount(contribution);
    const ui = ctx.inject(['remote.actionCards'], (inner) => { registerUi(inner, registry); });
    try {
        await ui;
    }
    catch (error) {
        await ui.dispose();
        await unmount();
        throw error;
    }
    return async () => { await ui.dispose(); await unmount(); };
}
function registerUi(ctx, registry) {
    ctx.effect(() => ctx.locale.register('actionCards', { en, zh, ja, es, fr, de, ru, pt }), 'action-cards: locale');
    ctx.slots.inject('conversation.chat.turnTail', () => ctx.slots.register({
        name: 'conversation.chat.turnTail', id: '@deepseek-ai/dsh-client-ui-action-cards', locale: 'actionCards',
        inject: (sessionId) => ({
            sessionId,
            hooks: { bodies: registry.source },
            bind: locale => ctx.locale.bind(locale),
            act: async (cardId, verb, payload) => {
                const result = await ctx.remote.actionCards.act(sessionId, cardId, verb, payload);
                return result.ok ? result.value : undefined;
            },
        }),
    }, ActionCardTail));
    ctx.slots.inject('conversation.chat.markdown.fence', () => ctx.slots.register({ name: 'conversation.chat.markdown.fence', key: ACTION_CARD_FENCE, id: '@deepseek-ai/dsh-client-ui-action-cards/block' }, HiddenCardBlock));
}
//# sourceMappingURL=mount.js.map