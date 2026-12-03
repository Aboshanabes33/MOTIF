/** Projection of the section list's registrations into the titles the panel draws. */
import type { Context as ClientContext } from '@deepseek-ai/cordis';
import type { ObservableSnapshot } from '@deepseek-ai/dsh-client-store';
import { type StoredEntry } from '@deepseek-ai/dsh-client-ui-slots';
import type { SessionPanelSectionEntry } from './slots.ts';
/**
 * Project live section registrations in display order. A registration
 * without a label cannot be titled; it is reported and left out.
 * @param entries - shadowing winners of the section list in ledger order.
 * @param report - receives one message per unlabeled registration.
 * @returns sections ordered by ascending `order`, then registration order.
 */
export declare function projectSections(entries: readonly StoredEntry[], report: (message: string) => void): readonly SessionPanelSectionEntry[];
/**
 * Observable section roster: recomputed when the section list's ledger or
 * the active locale changes, and identity-stable between changes.
 * @param ctx - client context whose slot registry and locale the roster follows.
 * @returns the section source.
 */
export declare function sectionSource(ctx: ClientContext): ObservableSnapshot<readonly SessionPanelSectionEntry[]>;
//# sourceMappingURL=sections.d.ts.map