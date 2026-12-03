/** Motif settings surfaces: the AI-connection onboarding and Brand management. */
import type { Context } from '@deepseek-ai/cordis';
import { type MotifCopy } from './locales.ts';
declare module '@deepseek-ai/dsh-client-ui-slots' {
    interface LocaleNamespaceMap {
        /** Motif's onboarding and Brand copy. */
        'settings.motif': MotifCopy;
    }
}
declare module '@deepseek-ai/dsh-api-session-controller/client' {
    interface SessionReferenceSourceMap {
        /** Edit Requests the Brand editor sends into a Brand workspace Session. */
        motifEditRequest: unknown;
    }
}
/** Services the surfaces use. */
export declare const inject: string[];
/**
 * Register the two Motif settings sections.
 * @param ctx - browser plugin context.
 */
export declare function apply(ctx: Context): void;
//# sourceMappingURL=index.d.ts.map