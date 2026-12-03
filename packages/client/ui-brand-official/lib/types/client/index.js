import { OfficialBrandMark, OfficialBrandName } from "./Brand.js";
/** Required service: the UI slot registry. */
export const inject = ['slots'];
/**
 * Fill the sidebar brand slots with the Motif identity in every build profile.
 * @param ctx - Client root context.
 */
export function apply(ctx) {
    ctx.slots.inject('sidebar.brand.mark', () => ctx.slots.register({
        name: 'sidebar.brand.mark',
    }, OfficialBrandMark));
    ctx.slots.inject('sidebar.brand.name', () => ctx.slots.register({
        name: 'sidebar.brand.name',
    }, OfficialBrandName));
}
//# sourceMappingURL=index.js.map