import { JobsRunningIndicator, JobsSection } from "./JobsSection.js";
import { createJobsSectionStore } from "./jobs-store.js";
import { en, ja, es, fr, de, ru, pt, NS, zh } from "./locales.js";
/** Required services: the jobs rosters, observations, and kill, the slot registry, and dictionaries. */
export const inject = ['jobs', 'slots', 'locale'];
/**
 * Client plugin body: register the dictionaries, the Session panel section, and its running dot on the panel toggle.
 * @param ctx - client root context.
 */
export function apply(ctx) {
    ctx.effect(() => ctx.locale.register(NS, { zh, en, ja, es, fr, de, ru, pt }), 'ui-jobs: dictionaries');
    const t = ctx.locale.bind(NS);
    ctx.slots.inject('conversation.session.panel.section', () => ctx.slots.register({
        name: 'conversation.session.panel.section',
        id: 'background-jobs',
        // After change requests (100) and subagents (200).
        order: 300,
        label: () => t('list.aria'),
        locale: NS,
        store: createJobsSectionStore(),
        inject: () => ({
            hooks: { jobs: ctx.jobs.state },
            watchRows: sessionId => ctx.jobs.watchRows(sessionId),
            observe: (sessionId, id) => ctx.jobs.observe(sessionId, id),
            // The brand is nominal typing only; the row key is the registry id the
            // roster stream delivered, so the wire boundary stamps it back here.
            killJob: async (sessionId, jobId) => (await ctx.jobs.kill(sessionId, jobId)).ok,
        }),
    }, JobsSection));
    ctx.slots.inject('conversation.session.panel.indicator', () => ctx.slots.register({
        name: 'conversation.session.panel.indicator',
        id: 'background-jobs.running',
        // Below an attention mark, which paints above running dots.
        order: 20,
        locale: NS,
        inject: () => ({
            hooks: { jobs: ctx.jobs.state },
            watchRows: sessionId => ctx.jobs.watchRows(sessionId),
        }),
    }, JobsRunningIndicator));
}
//# sourceMappingURL=index.js.map