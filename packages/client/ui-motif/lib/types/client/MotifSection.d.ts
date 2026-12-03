import { type DeveloperModePreference } from './DeveloperMode.tsx';
import type { ReactNode } from 'react';
import type { MotifActionResult, MotifApiKeySaveRequest, MotifApiKeySaveResult, MotifApiKeyStatus, MotifApiKeyTestRequest, MotifApiKeyTestResult, MotifApiProvider, MotifBrand, MotifBrandCreateRequest, MotifBrandIdentity, MotifSnapshot, MotifTimelineEntry, MotifWebsiteSuggestion } from '@deepseek-ai/dsh-motif-core/types';
import type { MotifCopy } from './locales.ts';
/** Values every Motif settings surface receives through its slot `inject`. */
export interface MotifInjected {
    developerMode?: DeveloperModePreference;
    /** Copy resolver bound to this package's locale namespace. */
    t: (key: MotifCopy, vars?: Readonly<Record<string, string | number>>) => string;
    /** Read both backend cards and every Brand. */
    load: () => Promise<MotifSnapshot>;
    /** Install one official tool. */
    install: (backend: 'claude-code' | 'codex') => Promise<{
        ok: boolean;
        message: string;
    }>;
    /** Start one provider's own sign-in. */
    signIn: (backend: 'claude-code' | 'codex') => Promise<{
        ok: boolean;
        message: string;
    }>;
    /** Send one short test request. */
    test: (backend: 'claude-code' | 'codex') => Promise<{
        ok: boolean;
        message: string;
    }>;
    /** Persist a new Brand and register its workspace. */
    createBrand: (request: MotifBrandCreateRequest) => Promise<{
        workspaceId: string;
    }>;
    /** Open a Brand's workspace. */
    openBrand: (workspaceId: string) => void;
    /** Validate, store, and verify one provider API key. */
    saveApiKey: (request: MotifApiKeySaveRequest) => Promise<MotifApiKeySaveResult>;
    /** Verify a draft key, or the stored key when the request carries none. */
    testApiKey: (request: MotifApiKeyTestRequest) => Promise<MotifApiKeyTestResult>;
    /** Remove one provider's stored key. */
    deleteApiKey: (provider: MotifApiProvider) => Promise<MotifActionResult>;
    /** UI-safe status of one provider's stored key. */
    apiKeyStatus: (provider: MotifApiProvider) => Promise<MotifApiKeyStatus>;
    /** Read the default model and every model the relay routes offer. */
    loadModels: () => Promise<MotifModelCatalog>;
    /** Save the default model new Sessions start with. */
    selectModel: (provider: string, model: string) => Promise<{
        provider: string;
        model: string;
    }>;
    /** Read one Brand's real timeline files from its folder. */
    loadTimeline: (brand: MotifBrand) => Promise<readonly MotifTimelineEntry[]>;
    /**
     * Submit one Edit Request to the Brand's real workspace Session (the MOTIF
     * session/relay flow). Aborting the signal cancels the in-flight turn.
     */
    sendEditRequest: (brand: MotifBrand, text: string, signal: AbortSignal) => Promise<{
        ok: boolean;
        message: string;
    }>;
    /**
     * Analyze one public web page into a Brand identity suggestion. Aborting the
     * signal stops the wait; the bounded host fetch may finish in the background.
     */
    analyzeWebsite: (url: string, signal: AbortSignal) => Promise<MotifWebsiteSuggestion>;
}
type Props = {
    [K in keyof MotifInjected]?: MotifInjected[K] | undefined;
};
/** One selectable model on a Motif relay route. */
export interface MotifModelOption {
    /** Provider route id (e.g. `motif-relay-claude`). */
    readonly provider: string;
    /** Provider display label. */
    readonly providerLabel: string;
    /** Model id the route offers. */
    readonly id: string;
    /** Model display name. */
    readonly name: string;
    /** Optional user-facing distinction. */
    readonly description?: string;
}
/** The model picker's data: the current default and every relay-route option. */
export interface MotifModelCatalog {
    /** Selection new Sessions start with. */
    readonly current: {
        readonly provider: string;
        readonly model: string;
    };
    /** Models offered by Motif's relay routes. */
    readonly options: readonly MotifModelOption[];
}
/**
 * AI-connection page: one card per backend, a three-step explanation, and the
 * provider's own sign-in. Replaces the former Models page.
 * @param props - slot inject face.
 * @returns the AI section.
 */
export declare function AiSection({ t, load, install, signIn, test, saveApiKey, testApiKey, deleteApiKey, apiKeyStatus, loadModels, selectModel, }: Props): import("react").JSX.Element;
/**
 * The model card: pick which relay model answers Edit Requests. The choice is
 * the default new Sessions start with; a Session's own model menu can still
 * override it for that Session.
 */
export declare function ModelCard({ t, loadModels, selectModel }: {
    t: (key: MotifCopy, vars?: Readonly<Record<string, string | number>>) => string;
    loadModels: MotifInjected['loadModels'] | undefined;
    selectModel: MotifInjected['selectModel'] | undefined;
}): import("react").JSX.Element;
/**
 * The no-subscription card: validate, store, and verify one provider API key,
 * and manage the stored key. The key value never leaves this card except to
 * the Host save/test Remotes.
 */
export declare function ApiKeyCard({ t, saveApiKey, testApiKey, deleteApiKey, apiKeyStatus }: {
    t: (key: MotifCopy, vars?: Readonly<Record<string, string | number>>) => string;
    saveApiKey: MotifInjected['saveApiKey'] | undefined;
    testApiKey: MotifInjected['testApiKey'] | undefined;
    deleteApiKey: MotifInjected['deleteApiKey'] | undefined;
    apiKeyStatus: MotifInjected['apiKeyStatus'] | undefined;
}): import("react").JSX.Element;
/**
 * Brands page: saved identity cards, the New Brand entry, and the three start
 * paths the product offers.
 * @param props - slot inject face.
 * @returns the Brands section.
 */
export declare function BrandsSection({ t, load, createBrand, openBrand, analyzeWebsite, loadTimeline, sendEditRequest }: Props): import("react").JSX.Element;
export interface MotifBrandCreateInitial {
    /** Suggested Brand name, when known. */
    name?: string;
    /** Suggested identity tokens. */
    identity: MotifBrandIdentity;
    /** Human-readable origin of the suggestion (for example, the analyzed URL). */
    source: string;
}
/** Props the settings shell passes to the first-run connection step. */
export interface MotifOnboardingProps extends Partial<MotifInjected> {
    /** Shell-owned completion callback; persists that this step was seen. */
    complete?: () => void;
    /** Open a settings section by id. */
    openSection?: (id: string) => void;
}
/**
 * First-run step for the connection check: the product asks once, shows what
 * it found, and hands the install/sign-in work to the AI settings page.
 * @param props - injected Motif face plus the shell's completion callbacks.
 * @returns a modal welcome card that never blocks the app after dismissal.
 */
export declare function MotifOnboarding({ t, load, complete, openSection }: MotifOnboardingProps): import("react").JSX.Element;
/**
 * Brand editor: the composer submits Edit Requests to the Brand's real
 * workspace Session (the session/relay flow), and the timeline lists the
 * Brand folder's real timeline files. Controls without a real flow behind
 * them, such as Export, stay disabled with an explanation instead of
 * pretending to work.
 * @param props - the Brand, the injected services, and the close handler.
 * @returns the editor dialog.
 */
export declare function WebsiteStart({ t, analyzeWebsite, onCancel, onAnalyzed }: {
    t: (key: MotifCopy, vars?: Readonly<Record<string, string | number>>) => string;
    analyzeWebsite: MotifInjected['analyzeWebsite'];
    onCancel: () => void;
    onAnalyzed: (suggestion: MotifWebsiteSuggestion) => void;
}): import("react").JSX.Element;
export declare function BrandEditor({ brand, t, onClose, loadTimeline, sendEditRequest }: {
    brand: MotifBrand;
    t?: MotifInjected['t'];
    onClose: () => void;
    loadTimeline?: MotifInjected['loadTimeline'] | undefined;
    sendEditRequest?: MotifInjected['sendEditRequest'] | undefined;
}): import("react").JSX.Element;
/** Blank-session home: the Brands page replaces the generic chat hero. */
export declare function MotifHome({ t, load, createBrand, openBrand }: Props): import("react").JSX.Element;
/** Frame hoc: keep the conversation body untouched once a Brand is open. */
export declare function MotifHomeFrame({ hero, children, t, load, createBrand, openBrand, developerMode }: Props & {
    hero: boolean;
    children?: ReactNode;
}): import("react").JSX.Element;
export {};
//# sourceMappingURL=MotifSection.d.ts.map