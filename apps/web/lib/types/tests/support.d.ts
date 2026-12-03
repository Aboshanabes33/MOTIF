import type { Browser, Locator, Page } from 'playwright';
import { type MockInstance } from 'vitest';
import type { RegionRect } from '@deepseek-ai/dsh-client-web/src/window-drag/regions.ts';
/** The built page under test; `pnpm run test:web` rebuilds it before running. */
export declare const DIST_INDEX: string;
export declare const REPO_ROOT: string;
/** A visible control, including controls that declare no native window region. */
interface WindowControlBox extends Omit<RegionRect, 'draggable'> {
    /** Sample points where the browser hit test reaches this control or its content. */
    readonly hits: readonly (readonly [number, number])[];
}
/** Native region owners and optional control probes from one browser evaluation. */
export interface CollectedWindowSurface {
    readonly regions: readonly RegionRect[];
    /** Empty when no control probe was requested. */
    readonly controls: readonly WindowControlBox[];
}
/** Controls to probe alongside the native region owners. */
interface WindowControlProbe {
    readonly selector: string;
    /** Containers whose nested drag rows own their pixels independently of the container. */
    readonly containersWithDragRows: string;
}
/**
 * Collect visible native window regions in DOM order and optionally probe controls in the same frame.
 * Controls with computed `none` contribute no native rectangle but still receive hit-test probes.
 * @param page - Page whose current layout is sampled.
 * @param controlProbe - Control selectors; omit when only native regions are needed.
 * @returns Native regions with unclipped bounds and independently sampled controls.
 */
export declare function collectWindowSurface(page: Page, controlProbe?: WindowControlProbe): Promise<CollectedWindowSurface>;
/**
 * Read the `meta.description` an experimental bundle's plugin page shows for one locale.
 * @param bundle - Package directory under `packages/experimental`.
 * @param locale - Locale resource name, such as `en` or `zh`.
 * @returns The description text from `locale/<locale>.json`.
 */
export declare function experimentalBundleDescription(bundle: string, locale: string): string;
/**
 * Check the shared warning title, theme color, and compact body alignment.
 * @param dialog - visible warning dialog under test.
 */
export declare function assertWarningDialogLayout(dialog: Locator): Promise<void>;
/**
 * The built copy of a workspace package, as the dsh installation resolves it.
 * The Host plugins a scaffold profile loads run from built packages through
 * Node's own loader; a scaffold call that must share their module state
 * (app-boot keeps the root Include it mounted per context) has to run that
 * same copy, not the source a bare import gets through the tsconfig paths,
 * and not the test runner's own inlined copy of the built file either.
 * `require` of an ES module goes through Node's loader and shares its
 * module map with the plugins' imports; it needs a graph without top-level
 * await, which the built Host packages keep.
 * @param name - the workspace package name.
 * @returns the package's built module namespace, for the caller to type as the package's own.
 */
export declare function requireBuilt(name: string): unknown;
/**
 * Browser language a page must advertise to boot into the product's Chinese
 * surface: with no stored preference the client derives its initial locale
 * from the browser, and Playwright's default browser asks for English.
 */
export declare const ZH_BROWSER_LOCALE = "zh-CN";
/** Same-day anchor for seeded event times and the Asia/Shanghai browser clock. */
export declare const WEB_FIXTURE_TIME: number;
/**
 * Budget for a plugin-manager switch to republish its state after a click: the
 * click starts a Host profile write, and the store's follow-up `load()` re-reads
 * its inventory before the switch shows the new value. That chain measured
 * 0.5-0.8 s on an idle host and 2.0-4.8 s across 32 samples in a 16-worker lane,
 * so Vitest's 1-second `expect.poll` default expires first.
 */
export declare const PLUGIN_TOGGLE_SETTLE_MS = 10000;
/**
 * Pin the Host clock to the shared fixture day for one scenario suite.
 *
 * A rendered message clock gains a `clock.md` / `clock.ymd` date prefix as soon
 * as the message's local day differs from the renderer's, so a scenario whose
 * message times are stamped by the Host wall clock — a live composer send, or a
 * seed anchored from `Date.now()` — renders a different aria line once the run
 * spans `Asia/Shanghai` midnight. Reading the fixture day on both clocks makes
 * that calendar fact part of the scenario rather than of the run.
 *
 * The pinned clock advances with real elapsed time, so turn deadlines, session
 * ordering, and durations keep running.
 * @returns the installed `Date.now` spy, restored by the caller in teardown.
 */
export declare function pinHostClock(): MockInstance<typeof Date.now>;
/**
 * Pin a scenario page's calendar to the shared fixture day, advancing with real
 * time. Pair it with {@link pinHostClock} for a scenario that stamps its own
 * message times, and with `seedSession`'s `createdAt` for a seeded one.
 *
 * Only the page's `Date` reads the fixture day; native timers and
 * `requestAnimationFrame` keep their real scheduling. Playwright's
 * `page.clock` is not used: its server records clock state with the Vitest
 * worker's `Date.now`, which {@link pinHostClock} replaces, so after a
 * navigation the page clock replays the gap between the real and fixture days
 * and hands the resulting negative delay to native `setTimeout`. The browser
 * truncates that delay to a 32-bit integer, and in about half of the dates the
 * result is a positive delay of weeks that stops every page timer. The `Date`
 * override is installed for every later document and on the current one, and
 * stays until the page closes.
 * @param page - page whose calendar is pinned.
 */
export declare function pinBrowserClock(page: Page): Promise<void>;
/**
 * Open the standard browser-test page advertising English before client boot.
 * This keeps role locators and goldens deterministic while leaving the Host
 * settings document free to override the provisional browser-derived locale;
 * scenarios asserting the Chinese surface advertise
 * {@link ZH_BROWSER_LOCALE} instead. The context uses Asia/Shanghai to preserve
 * the recorded Web user-source timezone independently of the host timezone.
 * @param browser - Playwright browser owning the page.
 * @param height - Viewport height; width is fixed to the lane baseline.
 * @returns the initialized page.
 */
export declare function newEnglishPage(browser: Browser, height?: number): Promise<Page>;
/**
 * Scroll a locator whose rendered element can be replaced during layout.
 * @param target - locator resolved again when its previous element detached.
 */
export declare function scrollIntoView(target: Locator): Promise<void>;
/**
 * Request one earlier page without scrolling the transcript to its automatic pagination threshold.
 * @param page - Page showing the English Chat history control.
 */
export declare function loadEarlierChatPage(page: Page): Promise<void>;
/**
 * Expand every eligible Turn process and secondary group so a Tool-focused
 * scenario can exercise the original row contract beneath product-default
 * compact Chat presentation.
 * @param page - page containing the Chat view.
 */
export declare function expandTurnProcesses(page: Page): Promise<void>;
/**
 * Expand the settled Turn process and secondary group containing a hidden descendant.
 * @param page - page containing the Chat view.
 * @param target - descendant whose outer process disclosures should open.
 */
export declare function expandOwningTurnProcess(page: Page, target: Locator): Promise<void>;
/** Fail loud on a stale checkout instead of testing yesterday's bundle. */
export declare function requireDist(): void;
/** OS-assigned free port, released before use (the spawned `dsh web` needs a concrete --port). */
export declare function probeFreePort(): Promise<number>;
/**
 * Open collapsed mobile navigation before using a sidebar action.
 * @param page - browser page with the mounted sidebar.
 * @param locale - current UI language.
 */
export declare function revealNavigationDrawer(page: Page, locale: 'en' | 'zh' | 'ja' | 'de'): Promise<void>;
/**
 * Drive the hero's workspace picker through the composed directory dialog
 * until the live composer unlocks. A fresh world has no Workspace, so the boot
 * lands in the Workspace-trigger view state (startup auto-selection has nothing to
 * select); every scenario that types into the composer must connect one
 * first. With nothing to list, activating the composer surface raises the dialog directly —
 * adding a workspace is the picker's only entry. The directory is staged here
 * and adopted through the path editor, which is idempotent across the repeated
 * connects a scenario may make; creating a folder from inside the dialog (the
 * product's other half of the same route) is covered by
 * workspace-management.e2e.ts. The default name 'workspace' keeps the session
 * header cwd at <root>/workspace, the materialization proof several scenarios
 * assert.
 * @param page - the page under test.
 * @param root - host directory the workspace folder is staged in (the scaffold's `workspaceCwd`).
 * @param name - folder name staged and adopted as the workspace.
 */
export declare function connectFreshWorkspace(page: Page, root: string, name?: string): Promise<void>;
/**
 * {@link connectFreshWorkspace} over a page that advertises
 * {@link ZH_BROWSER_LOCALE}: the English helper's anchors assume the locale
 * most other scenarios boot, so a scenario that deliberately keeps zh needs
 * the localized picker copy.
 * @param page - the browser page under test.
 * @param root - workspace parent directory.
 * @param name - directory created under `root` and connected.
 * @param modelAvailable - require an editable composer when the selected model is available.
 */
export declare function connectFreshWorkspaceZh(page: Page, root: string, name?: string, modelAvailable?: boolean): Promise<void>;
/**
 * Replace the composer draft through per-key gestures. `fill()` issues
 * select-all and insertText inside one task; directly after a trigger-menu or
 * chip interaction Lexical's internal selection has not yet absorbed the DOM
 * selection, and the batched edit lands on a null selection and is silently
 * dropped, leaving the previous draft in place. Real keystrokes leave room for
 * `selectionchange` between keys, which is also what a user's typing does.
 *
 * Waits for the surface to be editable first. While the input machine is
 * adjudicating or submitting a send — and in every locked state (removed
 * session, no workspace, an owner block) — the composer renders read-only
 * with `contenteditable="false"` on the same element. `fill()` throws
 * immediately on that element, and `isEnabled()` reports `true` for a
 * `<div>` regardless of the attribute — so a gesture directly after a
 * submit must gate on the attribute, not on enablement. A running turn by
 * itself keeps the composer editable (that is what queueing types into).
 * @param page - the page under test.
 * @param input - the `[data-composer-input]` surface locator.
 * @param text - the replacement draft; `''` clears the draft. Must not
 * contain a newline: typed Enter submits the composer.
 */
export declare function writeComposerDraft(page: Page, input: ReturnType<Page['locator']>, text: string): Promise<void>;
/** Failure evidence goes to the gitignored .artifacts/ (repo convention). */
export declare function saveFailureShot(page: Page, name: string): Promise<void>;
/**
 * Assert a visible tooltip paints above the element a user would read through
 * it, at the bubble's center and bottom edge. The bubble ignores pointer events
 * by design, so the measurement enables them for its own duration; each probe
 * reports the bubble or the covering element, so a failure names its cover.
 * @param tooltip - locator for the visible `[role="tooltip"]` bubble.
 */
export declare function expectTooltipOnTop(tooltip: Locator): Promise<void>;
/**
 * The conversation engine's Context key format, restated here rather than
 * imported: these specs live in the Host compiler aggregate, which must not
 * reach the Client plane. The engine's own copy is
 * `conversationContextKey` in ui-conversation; a drift between them makes
 * the key miss its rendered node, so the assertion fails loudly.
 * @param kind - Definition kind.
 * @param id - Definition-local business identity.
 * @returns the engine-owned Context key.
 */
export declare function conversationContextKey(kind: string, id: string): string;
/** Open Settings through the sidebar account menu.
 * @param page - browser page with the mounted sidebar.
 * @param locale - current UI language.
 */
export declare function openSettings(page: Page, locale: 'en' | 'zh' | 'ja'): Promise<void>;
/** The Session panel toggle in the Session header. */
export declare function sessionPanelToggle(page: Page): Locator;
/**
 * Show the Session panel unless it already shows, and wait for its entrance
 * animation so geometry reads see the final position. A panel over the
 * conversation closes on presses outside it and a narrower window can hide
 * it, so each step that reads the panel shows it first. While the layout
 * settles after a resize the gutter can briefly read wide enough to dock, so
 * the toggle is pressed again until the panel stays visible.
 * @param page - the page under test.
 * @returns the panel.
 */
export declare function showSessionPanel(page: Page): Promise<Locator>;
/**
 * Close the Session panel shown over the conversation with Escape.
 * @param page - the page under test.
 */
export declare function dismissSessionPanel(page: Page): Promise<void>;
/**
 * Measure a Session panel fold control against a data row of its list: both
 * heights, how far the control's chevron sits from the row's state mark and
 * its text from the row's name, in px, and the control's type size and state.
 * @param control - the fold control row (`[data-session-panel-row="fold"]`).
 * @param row - a data row of the same list.
 * @param name - selector of the row's name element inside `row`.
 * @returns the measurements.
 */
export declare function foldControlLayout(control: Locator, row: Locator, name: string): Promise<{
    heights: [number, number];
    chevronOffset: number;
    textOffset: number;
    fontSize: string;
    expanded: string | null;
}>;
/**
 * Hide the Session panel unless it is already hidden.
 * @param page - the page under test.
 */
export declare function hideSessionPanel(page: Page): Promise<void>;
/**
 * The right Sidebar's fullscreen panel box: 1px wider than the viewport, so the
 * first column's divider sits past the window's left edge where the frame clips it.
 * @param viewport - the page viewport size.
 * @returns the panel's expected bounding box.
 */
export declare function fullscreenBox(viewport: {
    width: number;
    height: number;
}): {
    x: number;
    y: number;
    width: number;
    height: number;
};
export {};
//# sourceMappingURL=support.d.ts.map