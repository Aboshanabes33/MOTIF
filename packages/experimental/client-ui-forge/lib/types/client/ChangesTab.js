import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
/**
 * Body of the changes tab: the local changes of the Session's checkout in a
 * chosen scope, or the changes of one of its change requests, as one list of
 * file sections under a toolbar that jumps between files and switches the
 * layout. The view reads the changes when it opens, on each navigation, on
 * refresh, and when the change request's head or the checkout's `branch`
 * scope summary changes; a read keeps the previous changes on screen until it settles.
 * File sections receive values that keep their identity across renders, so a
 * render of the view redraws only the sections whose own values changed, and
 * an expanded file draws its lines once its section comes near the scrollport.
 */
import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, } from 'react';
import clsx from 'clsx';
import { Button, IconBranchOutlineRegular, IconChevronDownOutlineRegular, IconChevronsUpDownOutlineRegular, IconCompareSplitOutlineRegular, IconInfoOutlineRegular, IconFilesDiffOutlineRegular, IconNowrapFillRegular, IconRightUpOutlineRegular, IconWorkspaceTreeOutlineRegular, IconWrapFillRegular, Menu, Tooltip, } from '@deepseek-ai/dsh-client-ui-primitives';
import { assertNever } from '@deepseek-ai/dsh-util-values';
import { fileAddressFor, pathPartsOf } from '@deepseek-ai/dsh-util-workspace-path';
import { lensVersion } from "../lens-version.js";
import { sameReviewSource } from "./review-queue.js";
import { ReviewThread, useFileReview } from "./ReviewThread.js";
import { SubmitReview } from "./SubmitReview.js";
import { BaseMenu } from "./BaseMenu.js";
import { parseChangesAddress } from "./changes-address.js";
import { CommitMenu } from "./CommitMenu.js";
import { HideTestsSwitch, LensControl, LensMenu, LENSES, ViewedProgress } from "./ReviewControls.js";
import { viewedStateOf } from "./viewed-files.js";
import { hostViewedOf, useHostViewed } from "./host-viewed.js";
import { Counts, DiffFile } from "./DiffFile.js";
import { SectionReach } from "./section-reach.js";
import { FileTreePane } from "./FileTreePane.js";
import { changedFileTree, filesInTreeOrder } from "./file-tree.js";
import { ChangedFilesMenu } from "./ChangedFiles.js";
import { ChangesLoading } from "./ChangesLoading.js";
import { drawnLines, matchesHunks, revealGap, textLines } from "./diff-rows.js";
import { ChangeRequestGlyph } from "./glyphs.js";
import { useForgeCopy } from "./forge-copy.js";
import { RefreshGlyph } from "./RefreshGlyph.js";
import { ViewOptionsMenu } from "./ViewOptionsMenu.js";
import { foldedHunks, useLensRun } from "./lens-filter.js";
import { LensFilterMenu } from "./LensFilter.js";
import { observeToolbarFold } from "./toolbar-fold.js";
import { inFileOrder } from "./review-threads.js";
import { usePlacedThreads, useThreadRead } from "./thread-state.js";
import { ThreadList } from "./ThreadList.js";
import { numberOf, openChangeRequestOf, TONE_LABEL, toneOf } from "./status.js";
import css from './ChangesTab.module.css';
/** Files whose hunks draw more lines show the large-file notice until revealed. */
const LARGE_FILE_LINES = 1000;
/** Lines the files above may change before a file starts collapsed. */
const OPEN_LINES = 5000;
const NO_GAPS = new Map();
const NO_FOLDS = new Map();
const NO_PATHS = new Set();
const NO_ANNOTATIONS = new Map();
/** The toolbar row's close action, which has no menu to close. */
function noop() { }
const SCOPE_LABEL = {
    branch: 'diff.scope.branch',
    uncommitted: 'diff.scope.uncommitted',
    unstaged: 'diff.scope.unstaged',
    staged: 'diff.scope.staged',
};
const SCOPE_NOTE = {
    uncommitted: 'diff.scopeNote.uncommitted',
    unstaged: 'diff.scopeNote.unstaged',
    staged: 'diff.scopeNote.staged',
};
/** Failures with their own message; any other failure offers a retry. */
const FAILURE = {
    'forgePanel/not-a-checkout': 'checkout.none',
    'forgePanel/no-fork-point': 'diff.noForkPoint',
    'forgePanel/diff-too-large': 'diff.tooLarge',
    'forgePanel/filter-config-failed': 'diff.filterConfigFailed',
    'forgePanel/commits-missing': 'commits.missing',
    'forgePanel/commits-not-linear': 'commits.notLinear',
};
/** Failures of a chosen base branch, which offer the automatic fork point instead of a retry. */
const BASE_FAILURE = {
    'forgePanel/base-missing': 'diff.baseMissing',
    'forgePanel/no-fork-point': 'diff.baseUnrelated',
};
/**
 * Explain a failure of the `branch` scope that its chosen base branch caused.
 * @param failed - code of the failed read, or null.
 * @param base - branch the read compared with, or null for the automatic fork point and other scopes.
 * @param t - forge panel copy.
 * @returns the message naming the branch, or undefined for another failure or without a chosen branch.
 */
function baseFailureOf(failed, base, t) {
    const key = failed === null ? undefined : BASE_FAILURE[failed];
    return key === undefined || base === null ? undefined : t(key, { base: base.name });
}
/**
 * Read the changes a view shows. The whole change request also reads the host's viewed marks at the head of the latest
 * status, beside the diff; marks read at another head refuse the read as the diff refuses a moved head.
 * @param source - local changes or a change request.
 * @param scope - local scope to read.
 * @param commits - chosen commits of a change request, or null for all of it.
 * @param head - head commit of the change request's latest status, or null.
 * @param reads - the Remote reads.
 * @param signal - cancellation of the reads.
 * @returns the changes, or why they could not be read.
 */
async function readChanges(source, scope, commits, head, reads, signal) {
    if (source.kind === 'local') {
        const result = await reads.localDiff(scope, signal);
        if (!result.ok)
            return result;
        const { files, base, omitted } = result.value;
        return { ok: true, value: { kind: 'local', files, scope, base, omitted } };
    }
    const [result, marks] = await Promise.all([
        reads.changeRequestDiff(source.url, commits, signal),
        commits === null && head !== null && head !== '' ? reads.changeRequestViewed(source.url, head, signal) : Promise.resolve(null),
    ]);
    if (!result.ok)
        return result;
    if (marks !== null && !marks.ok && marks.error.code === 'forgePanel/stale-head')
        return marks;
    const { files, headSha, localAhead, fileUrls } = result.value;
    const viewed = hostViewedOf(marks, headSha);
    return { ok: true, value: { kind: 'change', files, url: source.url, headSha, commits, localAhead, fileUrls, viewed } };
}
/** The ref that identifies a comparison: the chosen base branch, or null for the automatic fork point and other scopes. */
function baseRefOf(scope) {
    return scope.kind === 'branch' ? scope.base : null;
}
/** The commits a local scope shows, or null for all of them and for scopes other than `branch`. */
function commitsOf(scope) {
    return scope.kind === 'branch' ? scope.commits : null;
}
/** The source review comments on loaded changes record: the change request head, or the local scope with its base. */
function reviewSourceOf(data) {
    return data.kind === 'local'
        ? { kind: 'local', scope: data.scope.kind, base: data.base, baseRef: baseRefOf(data.scope), commits: commitsOf(data.scope) }
        : { kind: 'change', url: data.url, headSha: data.headSha, commits: data.commits };
}
/**
 * Identity of a diff source for viewed marks: the change request or local scope with its base ref and chosen commits.
 * A change request's marks stay across head commits, so a file whose change a new push altered reads as changed.
 */
function viewedSourceOf(source) {
    return JSON.stringify(source.kind === 'local'
        ? ['local', source.scope, source.baseRef, source.commits]
        : ['change', source.url, source.commits]);
}
/**
 * The files that start expanded: every file not marked viewed until those above it change more than {@link OPEN_LINES} lines.
 * @param files - every file in display order.
 * @param marks - the viewed marks when the files loaded.
 * @returns the paths of the expanded files.
 */
function initiallyOpen(files, marks) {
    const open = new Set();
    let above = 0;
    for (const file of files) {
        if (above > OPEN_LINES)
            break;
        if (viewedStateOf(marks, file.path, file.digest) === 'viewed')
            continue;
        open.add(file.path);
        above += drawnLines(file);
    }
    return open;
}
/** Whether a file shows under a layer while test files hide or not, and among the files a filter lens keeps when one applies. */
function shownBy(file, lens, hideTests, kept = null) {
    return !(hideTests && file.layer === 'test') && (lens === 'all' || file.layer === lens)
        && (kept === null || Object.hasOwn(kept, file.path));
}
/** What a rename badge names: the old file name, or the old path when only the directory changed. */
function renamedFrom(previous, path) {
    const name = pathPartsOf(previous).name;
    return name === pathPartsOf(path).name ? previous : name;
}
/** The hover text of a file's path: both paths of a renamed file, else the path. */
function pathTooltipOf(file, t) {
    return file.status === 'renamed' && file.previousPath !== null ? t('diff.renamedPath', { from: file.previousPath, path: file.path }) : file.path;
}
/** The badge after a path: how the file changed, and whether a branch view's file is untracked. */
function badgeOf(file, data, t) {
    const parts = [];
    if (file.status === 'added')
        parts.push(t('diff.newFile'));
    else if (file.status === 'deleted')
        parts.push(t('diff.deletedFile'));
    else if (file.status === 'renamed' && file.previousPath !== null)
        parts.push(t('diff.renamed', { from: renamedFrom(file.previousPath, file.path) }));
    if (file.untracked && data.kind === 'local' && data.scope.kind === 'branch')
        parts.push(t('diff.badgeUncommitted'));
    return parts.join(' · ');
}
function ChangeHeader({ url, entry, openLink, commitMenu, reviewCount, reviewDisabled, onReview, t }) {
    const snapshot = entry?.snapshot ?? null;
    const number = numberOf(entry ?? { ref: null, url });
    const tone = toneOf(snapshot);
    const href = snapshot === null ? url : snapshot.url;
    return (_jsxs("div", { className: css.header, children: [_jsx(ChangeRequestGlyph, { tone: tone, label: t('change.stateAria', { state: t(TONE_LABEL[tone]) }) }), _jsx("span", { className: css.headerTitle, children: snapshot === null ? url : snapshot.title }), number !== null && _jsx("span", { className: css.headerNumber, children: t('change.number', { number }) }), _jsxs("span", { className: css.headerEnd, children: [commitMenu, _jsxs(Button, { size: "sm", variant: "outline", className: css.headerAction, disabled: reviewDisabled, onClick: onReview, children: [t('review.submit'), reviewCount > 0 ? ` (${reviewCount})` : ''] })] }), _jsx(Tooltip, { label: t('change.view'), side: "bottom", delayMs: 500, children: _jsx("button", { type: "button", className: css.tool, "aria-label": t('change.view'), onClick: () => { openLink(href); }, children: _jsx(IconRightUpOutlineRegular, { size: 14 }) }) })] }));
}
/**
 * The local view's header: for the `branch` scope, the checked-out branch, the base branch picker, and a note
 * that uncommitted changes count; for another scope, what it compares.
 */
function LocalHeader({ state, scope, base, missing, visible, diffBases, choose, commitMenu, createChangeRequest, t }) {
    const creatable = state !== null && state.repository !== null && openChangeRequestOf(state) === undefined;
    const checkout = state?.checkout.state === 'ready' ? state.checkout.checkout : null;
    const head = checkout?.branch ?? checkout?.commit ?? 'HEAD';
    return (_jsxs("div", { className: css.header, children: [scope === 'branch' ? _jsxs(_Fragment, { children: [_jsx("span", { className: css.headerIcon, children: _jsx(IconBranchOutlineRegular, { size: 15 }) }), _jsx(Tooltip, { label: head, side: "bottom", delayMs: 500, children: _jsx("span", { className: css.headerHead, tabIndex: 0, "data-forge-head": "", children: head }) }), _jsx("span", { className: css.headerArrow, "aria-hidden": "true", children: "\u2192" }), _jsx(BaseMenu, { chosen: base, label: base?.name ?? state?.local?.base ?? t('diff.base.automatic'), missing: missing, visible: visible, list: diffBases, choose: choose, t: t }), _jsx("span", { className: clsx(css.headerNote, css.headerSuffix), children: t('diff.base.uncommitted') })] }) : _jsxs(_Fragment, { children: [_jsx("span", { className: css.headerIcon, children: _jsx(IconFilesDiffOutlineRegular, { size: 15 }) }), _jsx("span", { className: css.headerNote, children: t(SCOPE_NOTE[scope]) })] }), (scope === 'branch' || creatable) && _jsxs("span", { className: css.headerEnd, children: [scope === 'branch' && commitMenu, creatable && _jsx(Button, { size: "sm", variant: "outline", className: css.headerAction, onClick: createChangeRequest, children: t('changes.local.create') })] })] }));
}
function ScopeMenu({ scope, choose, t }) {
    const [open, setOpen] = useState(false);
    const items = [
        { id: 'uncommitted', label: t(SCOPE_LABEL.uncommitted) },
        { id: 'unstaged', label: t(SCOPE_LABEL.unstaged) },
        { id: 'staged', label: t(SCOPE_LABEL.staged) },
        { type: 'separator', id: 'separator' },
        { id: 'branch', label: t(SCOPE_LABEL.branch) },
    ];
    return (_jsx(Menu, { open: open, portal: true, align: "start", dense: true, autoFocus: true, selectedId: scope, items: items, onClose: () => { setOpen(false); }, onSelect: (id) => {
            setOpen(false);
            choose(id);
        }, anchor: (_jsxs("button", { type: "button", className: css.select, "aria-haspopup": "menu", "aria-expanded": open, "data-forge-scope": scope, onClick: () => { setOpen(value => !value); }, children: [t(SCOPE_LABEL[scope]), _jsx(IconChevronDownOutlineRegular, { size: 12 })] })) }));
}
function Notice({ children, action }) {
    return (_jsxs("div", { className: css.notice, role: "status", children: [_jsx(IconInfoOutlineRegular, { size: 14 }), _jsx("span", { children: children }), action] }));
}
function OrphanReviews({ path, actions, t }) {
    const state = useFileReview(actions, path);
    return _jsxs("section", { className: css.reviewFile, "data-forge-review-file": path, children: [_jsx("h3", { children: path }), state.threads.map(thread => _jsx(ReviewThread, { thread: thread, actions: actions, locked: state.locked, outdated: true, t: t }, thread.key))] });
}
/**
 * Render the changes tab of one Session.
 * @param props - tab information, the tab's choices, the panel snapshot hook, reads and actions, and copy.
 * @returns the view body.
 */
export function ChangesTab({ useTabInfo, sessionId, usePanel, useAnnotations, ...props }) {
    const { tab } = useTabInfo();
    const target = useMemo(() => parseChangesAddress(tab.contentId), [tab.contentId]);
    if (target === undefined)
        throw new Error(`forge-panel: not a changes address "${tab.contentId}"`);
    const snapshot = usePanel(tab.visible ? 'visible' : 'inactive');
    const annotations = useAnnotations(tab.contentId);
    const tabActions = tab.actions;
    const openFile = useCallback((path) => {
        tabActions.openResource(fileAddressFor(sessionId, undefined, path));
    }, [tabActions, sessionId]);
    return _jsx(ChangesView, { ...props, tab: tab, source: target.source, target: target, snapshot: snapshot, annotations: annotations, openFile: openFile });
}
/**
 * Render the changes of a Session's checkout or of one change request.
 * @param props - tab facts, what the view shows, the view's choices, the panel facts, reads and actions, and copy.
 * @returns the view body.
 */
export function ChangesView({ tab, source, target, snapshot, annotations: viewAnnotations, openFile, quoteCopy, useStore, actions, reconnect, localDiff, diffBases, localText, localCommits, changeRequestDiff, changeRequestText, changeRequestCommits, changeRequestReview, changeRequestReviewWrite, viewedFiles, changeRequestViewed, setFileViewed, openLink, copyPath, createChangeRequest, addReviewToInput, addThreadToInput, reviewQueue, submitReview, report, useLenses, useExtensions, changesLens, renderSlot, t: translate, }) {
    const { navigation, signal } = tab;
    const state = snapshot?.state ?? null;
    const entry = source.kind === 'change' ? state?.changeRequests.find(item => item.url === source.url) : undefined;
    const { t, host: hostCopy } = useForgeCopy(translate, source.kind === 'change' ? source.url : null, entry?.forge ?? null);
    const queue = reviewQueue(tab);
    useSyncExternalStore(queue.subscribe, queue.getStatus);
    const reviewState = queue.getSnapshot();
    const [reviewOpen, setReviewOpen] = useState(false);
    const [reviewBusy, setReviewBusy] = useState(false);
    useEffect(() => { if (!tab.visible)
        setReviewOpen(false); }, [tab.visible]);
    const reviewRunning = useRef(false);
    const [reviewError, setReviewError] = useState(null);
    const publishReview = async (url, request, complete) => {
        if (reviewRunning.current || !queue.begin(request))
            return t('review.saveFailed');
        reviewRunning.current = true;
        setReviewBusy(true);
        setReviewError(null);
        try {
            const response = await submitReview(url, request);
            if (!response.ok || (!response.value.ok && response.value.code === 'unknown')) {
                setReviewError(t('review.unknown'));
                return t('review.unknown');
            }
            const result = response.value;
            if (!result.ok) {
                queue.finish(false);
                const message = result.code === 'stale' ? t('review.stale') : result.code === 'unsupported'
                    ? t('review.unsupported') : t('review.failed', { message: result.message });
                setReviewError(message);
                return message;
            }
            if (!complete(result.url))
                return t('review.unknown');
            if (request.kind === 'review')
                report('review.submitted', { tone: 'success' });
            else
                report('review.published', { tone: 'success', params: hostCopy });
            if (request.kind === 'review')
                setReviewOpen(false);
            return undefined;
        }
        catch (_error) {
            setReviewError(t('review.unknown'));
            return t('review.unknown');
        }
        finally {
            reviewRunning.current = false;
            setReviewBusy(false);
        }
    };
    // Every write that may have changed the threads reads them again; writes run one at a time, so a write that starts a
    // pending review settles before the next write looks for one.
    const [reviewRevision, setReviewRevision] = useState(0);
    const writing = useRef(Promise.resolve());
    /**
     * Send one write after the earlier ones.
     * @returns undefined once the host took it, else its message and whether its outcome is unknown.
     */
    const sendWrite = (url, write) => {
        const run = async () => {
            const response = await changeRequestReviewWrite(url, write);
            if (!response.ok) {
                if (response.error.code === 'forgePanel/not-bound') {
                    return { message: t('thread.writeFailed', { message: response.error.message }), unknown: false };
                }
                setReviewRevision(value => value + 1);
                return { message: t('thread.writeUnknown'), unknown: true };
            }
            const result = response.value;
            if (result.ok) {
                setReviewRevision(value => value + 1);
                return undefined;
            }
            switch (result.code) {
                case 'unsupported': return { message: t('thread.writeUnsupported'), unknown: false };
                case 'failed':
                    setReviewRevision(value => value + 1);
                    return { message: t('thread.writeFailed', { message: result.message }), unknown: false };
                case 'stale': return { message: t('thread.writeStale'), unknown: false };
                case 'unknown':
                    setReviewRevision(value => value + 1);
                    return { message: t('thread.writeUnknown'), unknown: true };
                /* v8 ignore next -- closed ForgeReviewWriteResult code union exhaustiveness guard */
                default: return assertNever(result.code, 'ForgeReviewWriteResult.code');
            }
        };
        const next = writing.current.then(run, run);
        writing.current = next;
        return next;
    };
    const writeReview = async (url, write) => (await sendWrite(url, write))?.message;
    const choices = useStore(store => store.byTab[tab.id]);
    const [wanted, setWanted] = useState(null);
    const [treeState, setTreeState] = useState({ query: '', collapsed: {}, selected: null });
    const [treePosition, setTreePosition] = useState('left');
    const [treeWidth, setTreeWidth] = useState(0);
    // The lens's labels set the least width of the tree they sit above.
    const [lensWidth, setLensWidth] = useState(0);
    const treeId = useId();
    const [chosen, setChosen] = useState({});
    // Each navigation applies once; its file, if it names one, opens and scrolls into view.
    useEffect(() => {
        if (choices?.navigated === navigation.revision)
            return;
        actions.navigated(tab.id, navigation.revision);
        // Every tab of this kind is a `forge-changes` resource address, so its params are that type's; the union is
        // narrowed on the field read, not validated.
        const params = navigation.params;
        const lensParam = params !== undefined && 'lens' in params ? params.lens : undefined;
        if (lensParam !== undefined)
            actions.filtered(tab.id, lensParam);
        const path = params !== undefined && 'path' in params ? params.path : undefined;
        if (path === undefined)
            return;
        setTreeState(value => ({ ...value, selected: path }));
        setChosen(value => ({ ...value, [path]: true }));
        setWanted({ path, center: null });
    }, [choices, navigation.revision, navigation.params, actions, tab.id]);
    // The tab's choices end with its record.
    useEffect(() => {
        const unmounted = new AbortController();
        signal.addEventListener('abort', () => { actions.forget(tab.id); }, { once: true, signal: unmounted.signal });
        return () => { unmounted.abort(); };
    }, [signal, actions, tab.id]);
    const [attempt, setAttempt] = useState(0);
    useEffect(() => tab.actions.bindCommands({ refresh: () => { setAttempt(value => value + 1); } }), [tab.actions]);
    const scope = choices?.scope ?? 'branch';
    const base = choices?.base ?? null;
    const chosenCommits = choices?.commits ?? null;
    const lens = choices?.lens ?? 'all';
    const hideTests = choices?.hideTests ?? false;
    const localScope = useMemo(() => scope === 'branch'
        ? { kind: 'branch', base: base?.ref ?? null, commits: chosenCommits } : { kind: scope }, [scope, base, chosenCommits]);
    const changeCommits = source.kind === 'change' ? chosenCommits : null;
    const changeUrlOf = source.kind === 'change' ? source.url : '';
    const listChangeCommits = useCallback((signal) => changeRequestCommits(changeUrlOf, signal), [changeRequestCommits, changeUrlOf]);
    const baseRef = base?.ref ?? null;
    const listLocalCommits = useCallback((signal) => localCommits(baseRef, signal), [localCommits, baseRef]);
    const split = choices?.split ?? true;
    const wrap = choices?.wrap ?? true;
    // A read starts once the panel state arrives and again when what it describes moves. A change request's read
    // also waits for its first status, which names the head, unless no provider serves it or its first poll failed.
    const pending = entry !== undefined && entry.ref !== null && entry.update === null;
    const head = entry?.snapshot?.headSha ?? (pending ? null : '');
    // An accepted review change the host announced, from any plugin, reads a change request's viewed marks again.
    const hostRevision = entry?.reviewRevision ?? 0;
    const version = state === null ? null : source.kind === 'local' ? `${scope}\n${JSON.stringify(state.local)}`
        : head === null ? null : `${head}\n${hostRevision}`;
    const headCommit = state !== null && state.checkout.state === 'ready' ? state.checkout.checkout.commit : null;
    // The commits change with the head of a change request, with the local HEAD, branch, or base, and on a refresh.
    const commitsVersion = `${attempt}\n${source.kind === 'local'
        ? `${baseRef ?? ''}\n${headCommit ?? ''}\n${JSON.stringify(state?.local ?? null)}` : head ?? ''}`;
    const dataKey = source.kind === 'local' ? JSON.stringify(localScope) : `change\n${JSON.stringify(changeCommits)}`;
    const [loaded, setLoaded] = useState(null);
    const [failure, setFailure] = useState(null);
    // Names the read the inputs ask for; it is in flight until `finished` matches it.
    const read = version === null ? null : `${dataKey}\n${navigation.revision}\n${attempt}\n${version}`;
    const [finished, setFinished] = useState(null);
    // A change request read refused because the head moved past its status stays in flight until a status later than
    // the one the read started with arrives; one that arrived during the read starts the next read at once.
    const statusAt = entry?.update?.fetchedAt ?? null;
    const latestStatusAt = useRef(statusAt);
    useEffect(() => { latestStatusAt.current = statusAt; }, [statusAt]);
    const [refused, setRefused] = useState(null);
    const waiting = refused !== null && refused.read === read && refused.statusAt === statusAt;
    useEffect(() => {
        if (!tab.visible || read === null || read === finished || waiting)
            return;
        const controller = new AbortController();
        const readAt = latestStatusAt.current;
        void readChanges(source, localScope, changeCommits, head, { localDiff, changeRequestDiff, changeRequestViewed }, controller.signal)
            .then((result) => {
            if (controller.signal.aborted)
                return;
            if (!result.ok && result.error.code === 'forgePanel/stale-head') {
                setRefused({ read, statusAt: readAt });
                setFailure(null);
                return;
            }
            setFinished(read);
            if (result.ok) {
                setLoaded({ key: dataKey, data: result.value });
                setFailure(null);
            }
            else {
                setFailure({ key: dataKey, code: result.error.code });
            }
        });
        return () => { controller.abort(); };
    }, [tab.visible, read, refused, waiting, source, localScope, changeCommits, head, dataKey, localDiff, changeRequestDiff,
        changeRequestViewed]);
    const data = loaded !== null && loaded.key === dataKey ? loaded.data : null;
    // Threads show only while they were read at the head of the latest status and, for the whole change request, at
    // the head the shown diff was read at, so their positions number the shown files.
    const prHead = entry?.snapshot?.headSha ?? null;
    const prAuthor = entry?.snapshot?.author ?? null;
    const threadRead = useThreadRead({ visible: tab.visible, url: source.kind === 'change' ? source.url : null, head: prHead,
        updatedAt: entry?.snapshot?.updatedAt ?? null, statusAt, attempt, revision: reviewRevision + hostRevision, read: changeRequestReview });
    const review = data?.kind === 'change' && threadRead.review !== null && threadRead.review.headSha === prHead
        && (data.commits !== null || data.headSha === prHead) ? threadRead.review : null;
    const placed = usePlacedThreads(review, data?.kind === 'change' ? { head: prHead ?? '', end: data.headSha, commits: data.commits } : null);
    const [threadList, setThreadList] = useState({ open: false, filter: 'unresolved', claim: false });
    const threadsToggle = useRef(null);
    const [focus, setFocus] = useState(null);
    const allFiles = useMemo(() => filesInTreeOrder(changedFileTree(data?.files ?? [])), [data]);
    // A Host filter lens keeps files only once its result for the shown files arrived; until then every file shows.
    const extensions = useExtensions(current => current.state);
    const descriptions = useLenses(current => current);
    const hostLenses = extensions?.lenses ?? null;
    const chosenLens = choices?.filterLens ?? null;
    const activeEntry = chosenLens === null ? null : hostLenses?.find(item => item.id === chosenLens) ?? null;
    const activeLens = activeEntry?.id ?? null;
    const lensSource = useMemo(() => data === null ? null
        : data.kind === 'local' ? { kind: 'local', scope: data.scope } : { kind: 'change', url: data.url, commits: data.commits }, [data]);
    const filesVersion = useMemo(() => data === null ? null : lensVersion(data.files), [data]);
    const [lensAttempt, setLensAttempt] = useState(0);
    const lensRun = useLensRun({
        visible: tab.visible, lens: activeEntry, source: lensSource, version: filesVersion, attempt: lensAttempt, open: changesLens,
    });
    const kept = lensRun.run.kind === 'ready' ? lensRun.run.files : null;
    const files = useMemo(() => allFiles.filter(file => shownBy(file, lens, hideTests, kept)), [allFiles, lens, hideTests, kept]);
    const lensCounts = useMemo(() => Object.fromEntries(LENSES.map(item => [item,
        allFiles.filter(file => shownBy(file, item, hideTests, kept)).length])), [allFiles, hideTests, kept]);
    const lensTitle = (id) => {
        const described = descriptions.find(item => item.id === id);
        return described === undefined ? id : described.title();
    };
    // The described lenses come in their described order, then the lenses no Client plugin describes, by their identity.
    const offered = hostLenses ?? [];
    const lensChoices = [
        ...descriptions.flatMap(item => offered.filter(entry => entry.id === item.id)),
        ...offered.filter(entry => !descriptions.some(item => item.id === entry.id)),
    ].map((entry) => {
        const result = lensRun.resultOf(entry);
        const count = result === undefined ? null : allFiles.filter(file => shownBy(file, lens, hideTests, result)).length;
        return { id: entry.id, title: lensTitle(entry.id), count };
    });
    const chosenChoice = lensChoices.find(item => item.id === activeLens) ?? null;
    // A lens the Host withdrew, as when its plugin unloaded, stops filtering; the reader is told once.
    const withdrawn = chosenLens !== null && hostLenses !== null && activeEntry === null ? chosenLens : null;
    useEffect(() => {
        if (withdrawn === null)
            return;
        actions.filtered(tab.id, null);
        report('filterLens.removed', { params: { lens: live.current.lensTitle(withdrawn) } });
    }, [withdrawn, actions, tab.id, report]);
    const chooseLens = (next) => { actions.filtered(tab.id, next); };
    // The hunks each kept file folds stay folded until the reader shows them for that file; a new result folds again.
    const [unfolded, setUnfolded] = useState({ kept: null, paths: new Set() });
    const shownPaths = unfolded.kept === kept ? unfolded.paths : NO_PATHS;
    const foldTitle = chosenChoice?.title ?? '';
    const folds = useMemo(() => {
        if (kept === null)
            return NO_FOLDS;
        const map = new Map();
        for (const file of allFiles) {
            const keep = kept[file.path];
            if (keep === undefined || shownPaths.has(file.path))
                continue;
            const hunks = foldedHunks(file.hunks, keep);
            if (hunks.size > 0)
                map.set(file.path, { hunks, lens: foldTitle });
        }
        return map;
    }, [allFiles, kept, shownPaths, foldTitle]);
    const annotations = viewAnnotations ?? NO_ANNOTATIONS;
    // Annotations wait for the Host's limit.
    const annotationLimit = extensions?.maxAnnotationsPerFile;
    const shownSource = useMemo(() => data === null ? null : reviewSourceOf(data), [data]);
    const viewedKey = shownSource === null ? '' : viewedSourceOf(shownSource);
    const localMarks = useSyncExternalStore(viewedFiles.subscribe, () => viewedFiles.marksOf(viewedKey));
    const hostOwner = useMemo(() => data?.kind === 'change' && data.viewed !== null
        ? { url: data.url, headSha: data.headSha, files: data.files, viewed: data.viewed } : null, [data]);
    const host = useHostViewed(hostOwner, setFileViewed, (failure) => {
        if (failure.kind === 'stale')
            report('viewed.syncStale', { params: hostCopy });
        else if (failure.kind === 'unknown')
            report('viewed.syncUnknown', { params: { message: failure.message } });
        else
            report('viewed.syncFailed', { params: { ...hostCopy, message: failure.message } });
    });
    const marks = host?.marks ?? localMarks;
    // Files marked viewed at their current change, which the file tree draws subdued.
    const viewedPaths = useMemo(() => new Set(files.filter(file => viewedStateOf(marks, file.path, file.digest) === 'viewed').map(file => file.path)), [files, marks]);
    // The centered loader marks a first read; the toolbar's glyph turns only while shown changes are read again.
    const rereading = read !== null && finished !== read && data !== null;
    const failed = failure !== null && failure.key === dataKey ? failure.code : null;
    // Review marks can refresh while a file read is in flight. The commit supplies its text and the patch digests identify its gaps.
    const expansionSource = useMemo(() => data?.kind === 'change'
        ? JSON.stringify([data.url, data.headSha, data.commits?.from, data.commits?.to, data.files.map(file => file.digest)])
        : data, [data]);
    const [expansion, setExpansion] = useState({ source: null, texts: {}, open: {} });
    const current = expansion.source === expansionSource ? expansion : { source: expansionSource, texts: {}, open: {} };
    const latest = useRef(expansionSource);
    // Files whose new side was read ahead for highlighting in this comparison, each read at most once.
    const contextReads = useRef({ source: null, paths: new Set() });
    useLayoutEffect(() => { latest.current = expansionSource; }, [expansionSource]);
    const [revealed, setRevealed] = useState(new Set());
    // The line budget counts the files not marked viewed when the diff loads, so later marks leave it unchanged. A file stays
    // collapsed while it is marked viewed unless the reader expands it; a file whose change differs from its mark expands
    // like an unmarked one.
    const initial = useMemo(() => initiallyOpen(allFiles, marks), [allFiles]);
    const expandedByDefault = (file) => initial.has(file.path) && viewedStateOf(marks, file.path, file.digest) !== 'viewed';
    const isExpanded = (file) => chosen[file.path] ?? expandedByDefault(file);
    const sections = useRef(new Map());
    const scrollport = useRef(null);
    const toolbarRow = useRef(null);
    useLayoutEffect(() => {
        const row = toolbarRow.current;
        /* v8 ignore next -- the toolbar row renders in every state of the view */
        if (row === null)
            return;
        return observeToolbarFold(row);
    }, []);
    const reach = useMemo(() => new SectionReach(), []);
    const attachScrollport = useCallback((element) => {
        scrollport.current = element;
        reach.attach(element);
    }, [reach]);
    // A short final file cannot align with the viewport top; retain its jump until the reader scrolls away.
    const jumpPosition = useRef(null);
    useLayoutEffect(() => {
        if (!tab.visible || wanted === null || data === null)
            return;
        // A file the layer, the test switch, or the filter lens hides is shown before the view scrolls to it.
        const hidden = allFiles.find(file => file.path === wanted.path && !shownBy(file, lens, hideTests, kept));
        if (hidden !== undefined) {
            if (lens !== 'all')
                actions.lensed(tab.id, 'all');
            if (hideTests && hidden.layer === 'test')
                actions.toggledTests(tab.id);
            if (kept !== null && !Object.hasOwn(kept, hidden.path))
                actions.filtered(tab.id, null);
            return;
        }
        // The browser's scroll anchoring keeps the section in place while the sections above it draw their lines.
        const section = sections.current.get(wanted.path);
        section?.scrollIntoView({ block: 'start' });
        // A thread the reader opened from the thread list or a file's unresolved count centers inside its file, which the jump
        // expanded and revealed; the jump ends here, so a later jump to the file stops at its header.
        const { center } = wanted;
        if (center !== null) {
            /* v8 ignore next 4 -- a centered thread's file is drawn and its card unfolded, so both are found. */
            const card = [...section?.querySelectorAll('[data-forge-thread]') ?? []]
                .find(element => element.dataset.forgeThread === center.id);
            card?.scrollIntoView({ block: 'center' });
            if (center.focus)
                card?.focus({ preventScroll: true });
        }
        if (scrollport.current !== null)
            jumpPosition.current = { data, top: scrollport.current.scrollTop };
        setWanted(null);
    }, [tab.visible, wanted, data, allFiles, lens, hideTests, kept, actions, tab.id]);
    const refresh = () => { setAttempt(value => value + 1); };
    const root = state !== null && state.checkout.state === 'ready' ? state.checkout.checkout.root : null;
    // A chosen base branch that is gone or shares no history with HEAD offers the automatic fork point instead.
    const baseFailure = baseFailureOf(failed, source.kind === 'local' && scope === 'branch' ? base : null, t);
    // Configuration reads may recover after the user fixes Git settings or raises the output limit.
    const message = failed === null ? undefined : FAILURE[failed];
    const failureText = baseFailure ?? t(message ?? 'diff.error');
    const changeUrl = source.kind === 'change' ? entry?.snapshot?.url ?? source.url : null;
    const retry = baseFailure === undefined && (message === undefined || failed === 'forgePanel/filter-config-failed');
    const automaticBase = baseFailure !== undefined ? (_jsx(Button, { size: "sm", variant: "outline", onClick: () => { actions.based(tab.id, null); }, children: t('diff.useAutomaticBase') })) : (failed === 'forgePanel/commits-missing' || failed === 'forgePanel/commits-not-linear') && (_jsx(Button, { size: "sm", variant: "outline", onClick: () => { actions.committed(tab.id, null); }, children: t('commits.showAll') }));
    const update = (change) => {
        setExpansion((previous) => {
            if (latest.current !== expansionSource)
                return previous;
            return change(previous.source === expansionSource ? previous : { source: expansionSource, texts: {}, open: {} });
        });
    };
    const expand = (owner, file, index, expansion) => {
        const path = file.path;
        update(value => ({ ...value, open: { ...value.open, [path]: revealGap(value.open[path], index, expansion) } }));
        if (current.texts[path] !== undefined)
            return;
        update(value => ({ ...value, texts: { ...value.texts, [path]: 'loading' } }));
        const reading = owner.kind === 'local' ? localText(owner.scope, path) : changeRequestText(owner.url, owner.headSha, path);
        void reading.then((result) => {
            const lines = result.ok ? textLines(result.value) : undefined;
            if (lines !== undefined && matchesHunks(lines, file.hunks)) {
                update(value => ({ ...value, texts: { ...value.texts, [path]: lines } }));
                return;
            }
            if (result.ok)
                report('toast.expandStale');
            else
                report('toast.expandFailed', { params: { message: result.error.message } });
            update((value) => {
                const { [path]: _text, ...texts } = value.texts;
                const { [path]: _open, ...open } = value.open;
                return { ...value, texts, open };
            });
        });
    };
    /**
     * Read a local file's new side ahead of any expansion, once per comparison, so its rows can be highlighted with the
     * lines before them. A change request's files are not read for this, since each read costs a request to the code host.
     */
    const readContext = (owner, file) => {
        const path = file.path;
        if (owner.kind !== 'local')
            return;
        if (contextReads.current.source !== expansionSource)
            contextReads.current = { source: expansionSource, paths: new Set() };
        if (contextReads.current.paths.has(path))
            return;
        contextReads.current.paths.add(path);
        void localText(owner.scope, path).then((result) => {
            const lines = result.ok ? textLines(result.value) : undefined;
            // A read that fails or no longer matches leaves the file as it is, and an expansion reads it again and says why.
            if (lines === undefined || !matchesHunks(lines, file.hunks))
                return;
            update(value => value.texts[path] !== undefined ? value : { ...value, texts: { ...value.texts, [path]: lines } });
        });
    };
    const fileActions = (owner, file) => {
        const list = [{ label: 'diff.copyPath', run: () => { copyPath(file.path); } }];
        if (file.status === 'deleted')
            return list;
        if (owner.kind === 'local') {
            if (root !== null && openFile !== undefined) {
                list.push({ label: 'diff.openFileInSidebar', run: () => { openFile(`${root}/${file.path}`); } });
            }
        }
        else {
            const url = owner.fileUrls[file.path];
            if (url !== undefined)
                list.push({ label: 'diff.openFileInBrowser', run: () => { openLink(url); } });
        }
        return list;
    };
    // A review addresses the head commit, so it is submitted from the view of the whole change request. A pending review on
    // the code host is submitted or discarded there; without one, the summary and any comment drafts kept in the browser
    // are published as one review.
    const pendingReview = review?.pendingReview ?? null;
    const finishWrite = async (send, done) => {
        if (reviewRunning.current)
            return;
        reviewRunning.current = true;
        setReviewBusy(true);
        setReviewError(null);
        try {
            const failure = await send();
            if (failure !== undefined) {
                setReviewError(failure);
                return;
            }
            report(done, { tone: 'success' });
            setReviewOpen(false);
        }
        finally {
            reviewRunning.current = false;
            setReviewBusy(false);
        }
    };
    const reviewForm = tab.visible && data !== null && reviewOpen && data.kind === 'change' && data.commits === null && _jsx(SubmitReview, { queue: queue, url: data.url, headSha: data.headSha, pending: pendingReview, events: review?.reviewEvents ?? null, busy: reviewBusy, error: reviewError, close: () => { setReviewOpen(false); }, check: () => { openLink(data.url); }, reconcile: () => { queue.finish(false); setReviewError(null); }, submit: () => {
            const latest = queue.getSnapshot();
            if (pendingReview === null) {
                void publishReview(data.url, { kind: 'review', headSha: data.headSha, event: latest.event,
                    body: latest.body, comments: latest.comments.map(item => item.comment) }, url => queue.finish(true, url));
                return;
            }
            // The submission is kept as the write to reconcile until the host answers, so an unknown outcome blocks another
            // submission, which would otherwise publish a second review once the pending review no longer reads.
            void finishWrite(async () => {
                if (!queue.begin({ kind: 'review', headSha: data.headSha, event: latest.event, body: latest.body, comments: [] })) {
                    return t('review.saveFailed');
                }
                const refusal = await sendWrite(data.url, { kind: 'submit-pending', headSha: data.headSha, review: pendingReview.id,
                    event: latest.event, body: latest.body });
                if (refusal === undefined) {
                    if (!queue.finish(true))
                        report('review.saveFailed');
                    return undefined;
                }
                if (!refusal.unknown)
                    queue.finish(false);
                return refusal.message;
            }, 'review.submitted');
        }, discard: pendingReview === null ? undefined : () => {
            void finishWrite(() => writeReview(data.url, { kind: 'discard-pending', headSha: data.headSha, review: pendingReview.id }), 'review.discarded');
        }, t: t });
    /** Add a comment to the pending review on the code host at the head the comment was selected on. */
    const addPending = (selection) => {
        if (selection.source.kind !== 'change')
            return Promise.resolve(t('review.stale'));
        const { path, side, startLine, endLine, body } = selection.comment;
        return writeReview(selection.source.url, { kind: 'add-pending', headSha: selection.source.headSha, comment: { path, side, startLine, endLine, body } });
    };
    /** Report a reference or receipt removed from the view and offer to put it back where it was. */
    const reportRemoved = (removed) => {
        report('review.recordRemoved', { tone: 'success', undo: () => { if (!queue.restoreRecord(removed))
                report('toast.undoFailed'); } });
    };
    const recordActions = {
        source: shownSource ?? (source.kind === 'local'
            ? { kind: 'local', scope, base: null, baseRef: baseRefOf(localScope), commits: commitsOf(localScope) }
            : { kind: 'change', url: source.url, headSha: '', commits: changeCommits }),
        records: queue, addToInput: addReviewToInput, openLink, quoteCopy, onRemoved: reportRemoved,
    };
    const absentPaths = [...new Set([...reviewState.comments, ...reviewState.records.map(item => item.selection)]
            .filter(item => sameReviewSource(item.source, recordActions.source)).map(item => item.comment.path))]
        .filter(path => !data?.files.some(file => file.path === path));
    const orphanRecords = absentPaths.map(path => _jsx(OrphanReviews, { path: path, actions: recordActions, t: t }, path));
    // Thread groups keep their identity across renders that change neither the threads nor what their cards share, so
    // only the sections whose threads changed redraw.
    const url = data?.kind === 'change' ? data.url : null;
    const threadActions = useMemo(() => review === null || url === null ? null : {
        author: prAuthor,
        addToInput: (thread, range) => addThreadToInput(thread, url, range),
        quoteCopy,
        openLink,
        readText: (commit, path) => changeRequestText(url, commit, path),
        inputFailed: () => { live.current.report(quoteCopy?.failed ?? 'thread.inputFailed'); },
        focused: focus,
        writes: {
            write: (write) => live.current.writeReview(url, { ...write, headSha: review.headSha }),
            reviewStarted: review.pendingReview !== null,
            canReview: review.viewerCanReview,
        },
    }, [review, url, prAuthor, addThreadToInput, quoteCopy, openLink, changeRequestText, focus]);
    const fileThreads = useMemo(() => new Map(threadActions === null ? []
        : [...placed.files].map(([path, group]) => [path, { ...group, actions: threadActions }])), [placed.files, threadActions]);
    /** Show a file's next unresolved thread in display order after the one last shown, or its first. */
    const nextThread = (path) => {
        const order = inFileOrder(placed.entries.filter(({ thread }) => thread.path === path && !thread.resolved), allFiles.find(file => file.path === path));
        const next = order[(order.findIndex(({ thread }) => thread.id === focus?.id) + 1) % order.length];
        /* v8 ignore next -- the count that calls this shows only while the file has an unresolved thread. */
        if (next !== undefined)
            openThread(next, false);
    };
    /** Close the thread list at the reader's request and return the focus to its toggle. */
    const closeThreadList = () => {
        setThreadList(value => ({ ...value, open: false }));
        threadsToggle.current?.focus();
    };
    /**
     * Show a thread: all commits for a thread the chosen ones do not hold, whose diff holds the file of every thread with a
     * position at the head, then its file, with the thread unfolded and centered; `focusCard` moves the focus to it. A
     * thread on a file the shown changes lack opens on the host.
     */
    const openThread = ({ thread, place }, focusCard) => {
        if (place.kind === 'elsewhere')
            actions.committed(tab.id, null);
        else if (!allFiles.some(file => file.path === thread.path)) {
            const url = thread.comments[0]?.url ?? null;
            if (url !== null)
                openLink(url);
            return;
        }
        setFocus(value => ({ id: thread.id, revision: (value?.revision ?? 0) + 1 }));
        setRevealed(value => new Set([...value, thread.path]));
        jump(thread.path, { id: thread.id, focus: focusCard });
    };
    const jump = (path, center = null) => {
        setTreeState(value => ({ ...value, selected: path }));
        setChosen(value => ({ ...value, [path]: true }));
        setWanted({ path, center });
    };
    /**
     * The file being read: the file last jumped to while the scroll stays there, else the first file whose section still
     * reaches below the viewport top, so the gap between two cards at the top belongs to the file after it; past the last
     * section, the last file.
     */
    const currentIndex = (viewport) => {
        const remembered = jumpPosition.current;
        const index = remembered !== null && remembered.data === data && remembered.top === viewport.scrollTop
            ? files.findIndex(file => file.path === treeState.selected) : -1;
        if (index >= 0)
            return index;
        const top = viewport.getBoundingClientRect().top;
        const reading = files.findIndex((file) => {
            const section = sections.current.get(file.path);
            return section !== undefined && section.getBoundingClientRect().bottom > top + 1;
        });
        return reading >= 0 ? reading : Math.max(0, files.length - 1);
    };
    /** Whether a key press belongs to a field, a comment, a menu, or a text selection rather than to the file list. */
    const typing = (container, origin) => {
        const selection = window.getSelection();
        return !(origin instanceof HTMLElement) || !container.contains(origin)
            || origin.closest('input, textarea, select, [contenteditable]:not([contenteditable="false"]), [data-forge-comment], [role="menu"]') !== null
            || (selection !== null && !selection.isCollapsed);
    };
    const navigateFiles = (event) => {
        if (!tab.visible || event.defaultPrevented || event.nativeEvent.isComposing
            || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey
            || (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight'))
            return;
        const viewport = event.currentTarget;
        if (typing(viewport, event.target))
            return;
        const index = currentIndex(viewport);
        event.preventDefault();
        event.stopPropagation();
        const next = files[index + (event.key === 'ArrowRight' ? 1 : -1)];
        if (next === undefined)
            return;
        viewport.focus({ preventScroll: true });
        jump(next.path);
    };
    /** Mark a file viewed and collapse it, keeping its header in view, or clear its mark and expand it. */
    const markViewed = (owner, file, viewed) => {
        if (host !== null) {
            if (!host.mark(file.path, viewed))
                return;
        }
        else if (!viewedFiles.mark(viewedKey, owner.files, file.path, viewed)) {
            report('viewed.saveFailed');
            return;
        }
        const section = sections.current.get(file.path);
        const viewport = scrollport.current;
        if (viewed && section !== undefined && viewport !== null
            && section.getBoundingClientRect().top < viewport.getBoundingClientRect().top)
            setWanted({ path: file.path, center: null });
        // A new mark collapses the file through its default; clearing a mark expands it.
        setChosen(({ [file.path]: _choice, ...value }) => viewed ? value : { ...value, [file.path]: true });
    };
    /** The shown file whose section holds an element or a text node, if any. */
    const fileAt = (target) => {
        const element = target instanceof Element ? target : target instanceof Node ? target.parentElement : null;
        const path = element?.closest('[data-forge-diff-file]')?.getAttribute('data-forge-diff-file');
        return files.find(file => file.path === path);
    };
    // `V` marks or clears the file being read, from anywhere in the tab except fields, comments, and menus: the file
    // holding the focus, else the one holding the text cursor, as after clicking its code, else the file at the top.
    const toggleViewed = (event) => {
        const viewport = scrollport.current;
        if (!tab.visible || event.defaultPrevented || event.nativeEvent.isComposing || event.altKey || event.ctrlKey || event.metaKey
            || event.key.toLowerCase() !== 'v' || viewport === null || data === null || typing(event.currentTarget, event.target))
            return;
        const file = fileAt(event.target) ?? fileAt(window.getSelection()?.anchorNode) ?? files[currentIndex(viewport)];
        /* v8 ignore next -- the files region renders only while files show, so its position always names one */
        if (file === undefined)
            return;
        event.preventDefault();
        markViewed(data, file, viewedStateOf(marks, file.path, file.digest) !== 'viewed');
    };
    // What the section handlers and comment actions read when they run, replaced on every render. The assignment happens
    // during render rather than in an effect because the file menus read their actions while this same render draws them;
    // an effect would hand them the previous diff's links. A render React discards leaves values derived from the same
    // props and state, which the retried render assigns again.
    const callbacks = {
        data, expandedByDefault, expand, readContext, markViewed, fileActions, publishReview, writeReview, addPending, report, nextThread,
        lensTitle, renderSlot, kept, reportRemoved, t,
    };
    const live = useRef(callbacks);
    live.current = callbacks;
    const handlers = useMemo(() => ({
        toggle: (file) => {
            const byDefault = live.current.expandedByDefault(file);
            setChosen(value => ({ ...value, [file.path]: !(value[file.path] ?? byDefault) }));
        },
        reveal: (path) => { setRevealed(value => new Set([...value, path])); },
        expand: (file, index, expansion) => {
            const { data: owner, expand: open } = live.current;
            /* v8 ignore next -- sections render only while changes are loaded */
            if (owner !== null)
                open(owner, file, index, expansion);
        },
        readContext: (file) => {
            const { data: owner, readContext: read } = live.current;
            /* v8 ignore next -- sections render only while changes are loaded */
            if (owner !== null)
                read(owner, file);
        },
        view: (file, viewed) => {
            const { data: owner, markViewed: mark } = live.current;
            /* v8 ignore next -- sections render only while changes are loaded */
            if (owner !== null)
                mark(owner, file, viewed);
        },
        actions: (file) => {
            const { data: owner, fileActions: list } = live.current;
            /* v8 ignore next -- sections render only while changes are loaded */
            return owner === null ? [] : list(owner, file);
        },
        section: (path, element) => {
            if (element === null)
                sections.current.delete(path);
            else
                sections.current.set(path, element);
        },
        nextThread: (path) => { live.current.nextThread(path); },
        reach,
        annotation: (path, item) => target === null ? null : live.current.renderSlot('forge.diff.line.annotation', { target, path, annotation: item.annotation }, { entryKey: item.source }),
        fileMenu: (file, dismiss) => target === null ? null : live.current.renderSlot('forge.changes.file.menu', { target, file, dismiss }),
        unfold: (path) => {
            const { kept: current } = live.current;
            setUnfolded(value => ({ kept: current, paths: new Set([...(value.kept === current ? value.paths : []), path]) }));
        },
    }), [reach, target]);
    const reviewStarted = pendingReview !== null;
    const publishingBlocked = reviewState.uncertain !== null;
    // Comments on a commit range or on local changes go to the input only; a whole change request also takes comments on the
    // code host: into its pending review once the threads say the user may review, and on their own while the user has no
    // pending review, since GitHub refuses a single comment beside one and the view keeps one rule for every host.
    const whole = data?.kind === 'change' && data.commits === null;
    const queueable = whole && review?.viewerCanReview === true;
    const single = whole && pendingReview === null;
    const fileReview = useMemo(() => shownSource === null ? undefined : {
        source: shownSource,
        addToInput: addReviewToInput,
        quoteCopy,
        renderActions: owner => target === null ? null : live.current.renderSlot('forge.diff.comment.actions', { target, ...owner }),
        records: queue, openLink, reviewStarted,
        onQuoted: (selection) => { if (!queue.recordAgent(selection))
            live.current.report('review.saveFailed'); },
        onRemoved: (removed) => { live.current.reportRemoved(removed); },
        publishingBlocked,
        ...queueable ? { queue: (selection) => live.current.addPending(selection) } : {},
        ...single ? {
            publish: (selection) => selection.source.kind === 'change'
                ? live.current.publishReview(selection.source.url, { kind: 'comment', headSha: selection.source.headSha, comment: selection.comment }, url => queue.published(selection, url))
                : Promise.resolve(live.current.t('review.stale')),
        } : {},
    }, [shownSource, addReviewToInput, quoteCopy, queue, openLink, reviewStarted, publishingBlocked, queueable, single, target]);
    let body;
    if (data === null) {
        if (state === null && snapshot?.disconnected) {
            body = (_jsxs("div", { className: css.centered, children: [_jsx("span", { children: t('stream.failed') }), _jsx(Button, { size: "sm", variant: "outline", onClick: reconnect, children: t('retry') })] }));
        }
        else if (failed === null) {
            body = _jsx("div", { className: css.files, "aria-busy": "true", children: _jsx(ChangesLoading, { split: split, t: t }) });
        }
        else {
            body = (_jsxs("div", { className: css.centered, role: "status", children: [_jsx("span", { children: failureText }), (retry || changeUrl !== null || automaticBase !== false) && (_jsxs("div", { className: css.actions, children: [retry && _jsx(Button, { size: "sm", variant: "outline", onClick: refresh, children: t('retry') }), automaticBase, changeUrl !== null && (_jsx(Button, { size: "sm", variant: "outline", onClick: () => { openLink(changeUrl); }, children: t('diff.viewInBrowser') }))] }))] }));
        }
    }
    else if (data.files.length === 0) {
        body = _jsxs("div", { className: css.files, children: [orphanRecords, _jsx("div", { className: css.centered, children: t('diff.empty') })] });
    }
    else if (files.length === 0) {
        body = _jsxs("div", { className: css.files, children: [orphanRecords, _jsx("div", { className: css.centered, children: t('lens.empty') })] });
    }
    else {
        body = (_jsxs("div", { ref: attachScrollport, className: css.files, "data-forge-changes-scroll": "", role: "region", "aria-label": t('diff.allFiles', { count: files.length }), "aria-keyshortcuts": "ArrowLeft ArrowRight V", tabIndex: 0, onKeyDown: navigateFiles, onScroll: (event) => {
                if (jumpPosition.current?.top !== event.currentTarget.scrollTop)
                    jumpPosition.current = null;
            }, children: [files.map((file) => {
                    const path = file.path;
                    return (_jsx(DiffFile, { visible: tab.visible, file: file, review: fileReview, expanded: isExpanded(file), large: drawnLines(file) > LARGE_FILE_LINES, revealed: revealed.has(path), text: current.texts[path], open: current.open[path] ?? NO_GAPS, split: split, wrap: wrap, badge: badgeOf(file, data, t), tooltip: pathTooltipOf(file, t), threads: fileThreads.get(path), annotations: annotations.get(path), annotationLimit: annotationLimit, folded: folds.get(path), drawNow: wanted !== null && wanted.center !== null && wanted.path === path, viewed: viewedStateOf(marks, path, file.digest), viewedNote: host === null ? t('viewed.hint') : host.unavailable ? t('viewed.unavailable')
                            : host.saving(path) ? t('viewed.saving') : t('viewed.hintHost'), viewedDisabled: host !== null && (host.unavailable || host.saving(path)), handlers: handlers, t: t }, path));
                }), orphanRecords] }));
    }
    const navigator = {
        files, state: treeState, t, viewed: viewedPaths,
        filter: (query) => { setTreeState(value => ({ ...value, query })); },
        toggle: (path) => { setTreeState(value => ({ ...value, collapsed: { ...value.collapsed, [path]: value.collapsed[path] !== true } })); },
        jump,
        ...review === null ? {} : { threadCounts: placed.unresolved },
    };
    // The toolbar collapses every file while any is expanded, as the files on screen show, and expands every file otherwise.
    const anyExpanded = files.some(isExpanded);
    const expansionLabel = t(anyExpanded ? 'diff.collapseAll' : 'diff.expandAll');
    const toggleExpansion = () => { setChosen(Object.fromEntries(files.map(file => [file.path, !anyExpanded]))); };
    const toggleSplit = () => { actions.toggledSplit(tab.id); };
    const toggleWrap = () => { actions.toggledWrap(tab.id); };
    const toggleTests = () => { actions.toggledTests(tab.id); };
    const treeAction = t(treePosition === 'left' ? 'diff.moveFileTreeRight' : treePosition === 'right' ? 'diff.hideFileTree' : 'diff.showFileTreeLeft');
    let additions = 0;
    let deletions = 0;
    for (const file of files) {
        additions += file.additions;
        deletions += file.deletions;
    }
    const viewedCount = files.filter(file => viewedStateOf(marks, file.path, file.digest) === 'viewed').length;
    const treeShown = allFiles.length > 0 && treePosition !== 'hidden';
    const lensProps = { lens, counts: lensCounts, hideTests, choose: (next) => { actions.lensed(tab.id, next); }, t };
    const commitMenu = source.kind === 'local' && scope !== 'branch' ? null : _jsx(CommitMenu, { chosen: chosenCommits, visible: tab.visible, list: source.kind === 'local' ? listLocalCommits : listChangeCommits, kept: source.kind === 'local' ? 'newest' : 'oldest', version: commitsVersion, choose: (next) => { actions.committed(tab.id, next); }, t: t });
    const toolbarStyle = { '--forge-tree-width': `${treeWidth}px` };
    return (_jsxs("div", { className: css.root, "data-forge-changes": source.kind, onKeyDown: toggleViewed, children: [source.kind === 'local'
                ? _jsx(LocalHeader, { state: state, scope: scope, base: base, missing: failed === 'forgePanel/base-missing', visible: tab.visible, diffBases: diffBases, choose: (next) => { actions.based(tab.id, next); }, commitMenu: commitMenu, createChangeRequest: createChangeRequest, t: t })
                : _jsx(ChangeHeader, { url: source.url, entry: entry, openLink: openLink, commitMenu: commitMenu, reviewCount: (pendingReview?.comments ?? 0) + reviewState.comments.length, reviewDisabled: data === null || changeCommits !== null, onReview: () => { setReviewOpen(true); }, t: t }), !reviewOpen && reviewState.error !== null && _jsx(Notice, { children: t(reviewState.error === 'load' ? 'review.loadFailed' : 'review.saveFailed') }), !reviewOpen && reviewState.uncertain !== null && !reviewBusy && source.kind === 'change' && _jsxs("div", { className: css.reviewNotice, role: "alert", children: [_jsx("span", { children: t('review.unknown') }), reviewState.uncertain.kind === 'comment' && _jsx("blockquote", { children: reviewState.uncertain.comment.body }), _jsx(Button, { size: "sm", variant: "outline", onClick: () => { openLink(source.url); }, children: t('review.recheck') }), _jsx(Button, { size: "sm", variant: "outline", onClick: () => { queue.finish(false); setReviewError(null); }, children: t('review.confirmRetry') })] }), !reviewOpen && reviewError !== null && reviewState.uncertain === null && _jsx(Notice, { children: reviewError }), _jsxs("div", { className: css.toolbar, "data-tree": treeShown ? treePosition : 'hidden', style: toolbarStyle, children: [treeShown && _jsx("div", { className: css.lensCell, children: _jsx(LensControl, { ...lensProps, need: setLensWidth }) }), _jsxs("div", { ref: toolbarRow, className: css.toolbarMain, children: [tab.visible && source.kind === 'local' && _jsx(ScopeMenu, { scope: scope, choose: (next) => { actions.scoped(tab.id, next); }, t: t }), tab.visible && (_jsx("span", { className: css.filesSlot, children: _jsx(ChangedFilesMenu, { ...navigator, loading: data === null && failed === null, visible: true }) })), tab.visible && allFiles.length > 0 && (_jsx("span", { className: css.lensMenu, children: _jsx(LensMenu, { ...lensProps, visible: true }) })), allFiles.length > 0 && _jsx("span", { className: css.foldTests, children: _jsx(HideTestsSwitch, { hidden: hideTests, toggle: toggleTests, t: t }) }), tab.visible && allFiles.length > 0 && lensChoices.length > 0 && (_jsx("span", { className: activeLens === null ? css.foldTests : css.lensSlot, children: _jsx(LensFilterMenu, { lenses: lensChoices, chosen: chosenChoice, run: lensRun.run, choose: chooseLens, visible: true, t: t }) })), _jsx("span", { className: css.spacer, "data-fold-spacer": "" }), _jsx("span", { className: css.foldPlugins, children: target !== null && renderSlot('forge.changes.toolbar', { target, form: 'bar', close: noop }) }), review !== null && (review.threads.length > 0 || review.truncated) && (_jsxs("button", { ref: threadsToggle, type: "button", className: css.threadsToggle, "aria-pressed": threadList.open, "data-forge-threads-toggle": "", "aria-label": t('thread.listAria', { count: review.threads.length }), onClick: () => { setThreadList(value => ({ ...value, open: !value.open, claim: !value.open })); }, children: [t('thread.list'), _jsx("span", { className: css.threadsTotal, children: review.threads.length })] })), _jsx("span", { className: css.progressSlot, children: _jsx(ViewedProgress, { viewed: viewedCount, total: files.length, t: t }) }), files.length > 0 && (_jsx("span", { className: clsx(css.totals, css.foldViews), children: _jsx(Counts, { file: { additions, deletions, binary: false }, t: t }) })), _jsxs("span", { className: css.tools, children: [_jsx(Tooltip, { label: t('diff.refresh'), side: "bottom", delayMs: 500, children: _jsx("button", { type: "button", className: clsx(css.tool, css.foldRefresh), "aria-label": t('diff.refresh'), onClick: refresh, children: _jsx(RefreshGlyph, { busy: rereading, size: 16 }) }) }), _jsx(Tooltip, { label: expansionLabel, side: "bottom", delayMs: 500, children: _jsx("button", { type: "button", className: clsx(css.tool, css.foldViews), "data-expanded": anyExpanded ? '' : undefined, "aria-label": expansionLabel, disabled: files.length === 0, onClick: toggleExpansion, children: _jsx(IconChevronsUpDownOutlineRegular, {}) }) }), _jsx(Tooltip, { label: t(split ? 'diff.unified' : 'diff.split'), side: "bottom", delayMs: 500, children: _jsx("button", { type: "button", className: clsx(css.tool, css.foldViews), "aria-pressed": split, "aria-label": t('diff.splitAria'), onClick: toggleSplit, children: _jsx(IconCompareSplitOutlineRegular, { className: css.compareIcon }) }) }), _jsx(Tooltip, { label: t(wrap ? 'diff.nowrap' : 'diff.wrap'), side: "bottom", delayMs: 500, children: _jsx("button", { type: "button", className: clsx(css.tool, css.foldViews), "aria-pressed": wrap, "aria-label": t('diff.wrapAria'), onClick: toggleWrap, children: wrap ? _jsx(IconNowrapFillRegular, {}) : _jsx(IconWrapFillRegular, {}) }) }), _jsx("span", { className: css.treeToggle, children: _jsx(Tooltip, { label: treeAction, side: "bottom", delayMs: 500, children: _jsx("button", { type: "button", className: css.tool, "aria-label": treeAction, "aria-expanded": treePosition !== 'hidden', "aria-controls": treeId, disabled: allFiles.length === 0, onClick: () => { setTreePosition(value => value === 'left' ? 'right' : value === 'right' ? 'hidden' : 'left'); }, children: _jsx(IconWorkspaceTreeOutlineRegular, {}) }) }) }), _jsx(ViewOptionsMenu, { visible: tab.visible, options: {
                                            anyExpanded, hasFiles: files.length > 0, toggleExpansion, split, toggleSplit, wrap, toggleWrap,
                                            hideTests: allFiles.length > 0 ? hideTests : undefined, toggleTests, refresh,
                                            lenses: allFiles.length > 0 && activeLens === null ? lensChoices : [], chooseLens,
                                            plugins: close => target === null ? null : renderSlot('forge.changes.toolbar', { target, form: 'menu', close }),
                                        }, t: t })] })] })] }), data !== null && failed !== null && (_jsx(Notice, { action: retry
                    ? _jsx(Button, { size: "sm", variant: "outline", className: css.noticeAction, onClick: refresh, children: t('retry') })
                    : automaticBase !== false && _jsx("span", { className: css.noticeAction, children: automaticBase }), children: failureText })), data?.kind === 'change' && data.localAhead !== null && data.localAhead > 0 && (_jsx(Notice, { children: t('diff.stale', { count: data.localAhead }) })), data?.kind === 'local' && data.omitted > 0 && _jsx(Notice, { children: t('diff.omitted', { count: data.omitted }) }), lensRun.run.kind === 'failed' && chosenChoice !== null && (_jsx(Notice, { action: _jsxs("span", { className: css.noticeAction, children: [lensRun.run.code === 'forgePanel/lens-stale'
                            ? _jsx(Button, { size: "sm", variant: "outline", onClick: refresh, children: t('diff.refresh') })
                            : _jsx(Button, { size: "sm", variant: "outline", onClick: () => { setLensAttempt(value => value + 1); }, children: t('retry') }), _jsx(Button, { size: "sm", variant: "outline", onClick: () => { chooseLens(null); }, children: t('filterLens.clear') })] }), children: lensRun.run.code === 'forgePanel/lens-stale' ? t('filterLens.stale', { lens: chosenChoice.title })
                    : lensRun.run.code === 'forgePanel/lens-interrupted' ? t('filterLens.interrupted', { lens: chosenChoice.title })
                        : t('filterLens.failed', { lens: chosenChoice.title, message: lensRun.run.message }) })), data?.kind === 'change' && data.viewed?.kind === 'failed' && (_jsx(Notice, { action: _jsx(Button, { size: "sm", variant: "outline", className: css.noticeAction, onClick: refresh, children: t('retry') }), children: t('viewed.readFailed', { message: data.viewed.message }) })), data?.kind === 'change' && threadRead.failure !== null && (_jsx(Notice, { action: _jsx(Button, { size: "sm", variant: "outline", className: css.noticeAction, onClick: refresh, children: t('retry') }), children: t('thread.loadFailed', { message: threadRead.failure }) })), reviewForm, _jsxs("div", { className: css.body, children: [body, allFiles.length > 0 && (_jsx(FileTreePane, { ...navigator, id: treeId, position: treePosition, least: lensWidth, onWidth: setTreeWidth })), review !== null && data?.kind === 'change' && threadList.open && (_jsx(ThreadList, { entries: placed.entries, files: allFiles, truncated: review.truncated, url: data.url, filter: threadList.filter, choose: (filter) => { setThreadList(value => ({ ...value, filter })); }, claim: threadList.claim, claimed: () => { setThreadList(value => ({ ...value, claim: false })); }, open: (entry, covering) => {
                            // A list that covers the files closes and hands the focus to the thread it opens, which it would cover.
                            if (covering)
                                setThreadList(value => ({ ...value, open: false }));
                            openThread(entry, covering);
                        }, openLink: openLink, close: closeThreadList, t: t }))] })] }));
}
//# sourceMappingURL=ChangesTab.js.map