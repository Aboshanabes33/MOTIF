/** Host Remote of the forge panel: checkout, code host, sign-in, change request, and worktree state per Session. */
var __runInitializers = (this && this.__runInitializers) || function (thisArg, initializers, value) {
    var useValue = arguments.length > 2;
    for (var i = 0; i < initializers.length; i++) {
        value = useValue ? initializers[i].call(thisArg, value) : initializers[i].call(thisArg);
    }
    return useValue ? value : void 0;
};
var __esDecorate = (this && this.__esDecorate) || function (ctor, descriptorIn, decorators, contextIn, initializers, extraInitializers) {
    function accept(f) { if (f !== void 0 && typeof f !== "function") throw new TypeError("Function expected"); return f; }
    var kind = contextIn.kind, key = kind === "getter" ? "get" : kind === "setter" ? "set" : "value";
    var target = !descriptorIn && ctor ? contextIn["static"] ? ctor : ctor.prototype : null;
    var descriptor = descriptorIn || (target ? Object.getOwnPropertyDescriptor(target, contextIn.name) : {});
    var _, done = false;
    for (var i = decorators.length - 1; i >= 0; i--) {
        var context = {};
        for (var p in contextIn) context[p] = p === "access" ? {} : contextIn[p];
        for (var p in contextIn.access) context.access[p] = contextIn.access[p];
        context.addInitializer = function (f) { if (done) throw new TypeError("Cannot add initializers after decoration has completed"); extraInitializers.push(accept(f || null)); };
        var result = (0, decorators[i])(kind === "accessor" ? { get: descriptor.get, set: descriptor.set } : descriptor[key], context);
        if (kind === "accessor") {
            if (result === void 0) continue;
            if (result === null || typeof result !== "object") throw new TypeError("Object expected");
            if (_ = accept(result.get)) descriptor.get = _;
            if (_ = accept(result.set)) descriptor.set = _;
            if (_ = accept(result.init)) initializers.unshift(_);
        }
        else if (_ = accept(result)) {
            if (kind === "field") initializers.unshift(_);
            else descriptor[key] = _;
        }
    }
    if (target) Object.defineProperty(target, contextIn.name, descriptor);
    done = true;
};
import { Service } from '@deepseek-ai/cordis';
import z from '@deepseek-ai/schemastery';
import { changeRequestKey } from '@deepseek-ai/dsh-experimental-forge';
import { appendPluginRecord } from '@deepseek-ai/dsh-session';
import { MAX_TIMER_DELAY_MS } from '@deepseek-ai/dsh-timeout';
import { Remote, RemoteError, TypertRemoteService } from '@deepseek-ai/dsh-typert-protocol';
import { assertNever } from '@deepseek-ai/dsh-util-values';
import { gitIn, hasBranch, inspectCheckout } from "./git.js";
import { branchNameProblem } from "./branch-name.js";
import { parseDiff } from "./diff.js";
import { aheadOf, BaseMissing, baseBranches, chosenForkPoint, CommitsMissing, CommitsNotLinear, DiffTooLarge, FilterConfigError, forkPoint, localCommits, localDiff, localOldText, localText, NoForkPoint, } from "./local-diff.js";
import { LensCache, LensFailed, lensFrames, LensRegistry, LensWithdrawn, runLens } from "./lenses.js";
import { lensVersion } from "./lens-version.js";
import { rangeStart } from "./commit-range.js";
import { ATTRIBUTES_PATH, FileLayers } from "./layers.js";
import { missingWorktree, SessionPanel } from "./panel.js";
import { BASE_REF_PREFIXES, parseWorktreeBases, remoteOrder, remoteRepository } from "./parse.js";
import { PatchCache } from "./patch-cache.js";
import { ReviewCache } from "./review-cache.js";
import { ChangeRequestStates, changeRequestStatesDomain } from "./states.js";
import { Reader, ViewerLists } from "./viewer-lists.js";
import { forgeWorktreeProjection, messageOf, within, WORKTREE_RECORD, WorktreeCreations } from "./worktree.js";
/**
 * Serves the forge panel. Following a Session inspects the checkout of its
 * current directory using the Session's permissions and execution world, recognizes the
 * code host of the upstream remote or `origin`, probes sign-in for that host,
 * and polls the Session's bound change requests through `ctx.forge` until the
 * last follower of that Session leaves. A worktree request makes the panel
 * create a branch and checkout through an optional `ctx.worktrees` and enter
 * it while the Session's first message waits in the inbox, or at the first
 * step proposal of a message no wait took. After a failed or stopped attempt
 * the message keeps waiting for another attempt or for the request to be
 * withdrawn. A message also waits while the worktree the Session works in is
 * gone, until that worktree is checked out again or left for the source
 * checkout. Changes to a Session's checkout run as Agent maintenance, so a
 * message that arrives meanwhile waits for them.
 */
let ForgePanelController = (() => {
    let _classSuper = TypertRemoteService;
    let _instanceExtraInitializers = [];
    let _follow_decorators;
    let _changeRequestStates_decorators;
    let _reviewLists_decorators;
    let _reviewCount_decorators;
    let _reviewRefresh_decorators;
    let _reviewPoll_decorators;
    let _reviewChangeRequest_decorators;
    let _reviewDescription_decorators;
    let _reviewChecks_decorators;
    let _reviewThreads_decorators;
    let _reviewThreadWrite_decorators;
    let _reviewSubmit_decorators;
    let _reviewDiff_decorators;
    let _reviewCommits_decorators;
    let _reviewText_decorators;
    let _reviewViewed_decorators;
    let _reviewSetViewed_decorators;
    let _reviewMarkReady_decorators;
    let _reviewMerge_decorators;
    let _reviewRerunChecks_decorators;
    let _reviewRequestReviews_decorators;
    let _reviewReviewerCandidates_decorators;
    let _reviewUpdateBranch_decorators;
    let _reviewStage_decorators;
    let _worktreeCleanup_decorators;
    let _worktreeBases_decorators;
    let _diffBases_decorators;
    let _track_decorators;
    let _dismiss_decorators;
    let _refresh_decorators;
    let _localDiff_decorators;
    let _localCommits_decorators;
    let _localText_decorators;
    let _changeRequestChecks_decorators;
    let _changeRequestCommits_decorators;
    let _changeRequestDiff_decorators;
    let _changeRequestText_decorators;
    let _extensions_decorators;
    let _changesLens_decorators;
    let _changeRequestViewed_decorators;
    let _setFileViewed_decorators;
    let _changeRequestReview_decorators;
    let _submitReview_decorators;
    let _changeRequestReviewWrite_decorators;
    let _markReady_decorators;
    let _merge_decorators;
    let _rerunChecks_decorators;
    let _requestReviews_decorators;
    let _reviewerCandidates_decorators;
    let _updateBranch_decorators;
    let _requestWorktree_decorators;
    let _cancelWorktree_decorators;
    let _stopCreation_decorators;
    let _retryWorktree_decorators;
    let _restoreWorktree_decorators;
    let _continueInProject_decorators;
    return class ForgePanelController extends _classSuper {
        static {
            const _metadata = typeof Symbol === "function" && Symbol.metadata ? Object.create(_classSuper[Symbol.metadata] ?? null) : void 0;
            _follow_decorators = [Remote({ mode: 'stream' })];
            _changeRequestStates_decorators = [Remote({ mode: 'stream' })];
            _reviewLists_decorators = [Remote({ mode: 'stream' })];
            _reviewCount_decorators = [Remote({ mode: 'stream' })];
            _reviewRefresh_decorators = [Remote];
            _reviewPoll_decorators = [Remote];
            _reviewChangeRequest_decorators = [Remote({ mode: 'stream' })];
            _reviewDescription_decorators = [Remote];
            _reviewChecks_decorators = [Remote];
            _reviewThreads_decorators = [Remote];
            _reviewThreadWrite_decorators = [Remote];
            _reviewSubmit_decorators = [Remote];
            _reviewDiff_decorators = [Remote];
            _reviewCommits_decorators = [Remote];
            _reviewText_decorators = [Remote];
            _reviewViewed_decorators = [Remote];
            _reviewSetViewed_decorators = [Remote];
            _reviewMarkReady_decorators = [Remote];
            _reviewMerge_decorators = [Remote];
            _reviewRerunChecks_decorators = [Remote];
            _reviewRequestReviews_decorators = [Remote];
            _reviewReviewerCandidates_decorators = [Remote];
            _reviewUpdateBranch_decorators = [Remote];
            _reviewStage_decorators = [Remote];
            _worktreeCleanup_decorators = [Remote];
            _worktreeBases_decorators = [Remote];
            _diffBases_decorators = [Remote];
            _track_decorators = [Remote];
            _dismiss_decorators = [Remote];
            _refresh_decorators = [Remote];
            _localDiff_decorators = [Remote];
            _localCommits_decorators = [Remote];
            _localText_decorators = [Remote];
            _changeRequestChecks_decorators = [Remote];
            _changeRequestCommits_decorators = [Remote];
            _changeRequestDiff_decorators = [Remote];
            _changeRequestText_decorators = [Remote];
            _extensions_decorators = [Remote({ mode: 'stream' })];
            _changesLens_decorators = [Remote({ mode: 'stream' })];
            _changeRequestViewed_decorators = [Remote];
            _setFileViewed_decorators = [Remote];
            _changeRequestReview_decorators = [Remote];
            _submitReview_decorators = [Remote];
            _changeRequestReviewWrite_decorators = [Remote];
            _markReady_decorators = [Remote];
            _merge_decorators = [Remote];
            _rerunChecks_decorators = [Remote];
            _requestReviews_decorators = [Remote];
            _reviewerCandidates_decorators = [Remote];
            _updateBranch_decorators = [Remote];
            _requestWorktree_decorators = [Remote];
            _cancelWorktree_decorators = [Remote];
            _stopCreation_decorators = [Remote];
            _retryWorktree_decorators = [Remote];
            _restoreWorktree_decorators = [Remote];
            _continueInProject_decorators = [Remote];
            __esDecorate(this, null, _follow_decorators, { kind: "method", name: "follow", static: false, private: false, access: { has: obj => "follow" in obj, get: obj => obj.follow }, metadata: _metadata }, null, _instanceExtraInitializers);
            __esDecorate(this, null, _changeRequestStates_decorators, { kind: "method", name: "changeRequestStates", static: false, private: false, access: { has: obj => "changeRequestStates" in obj, get: obj => obj.changeRequestStates }, metadata: _metadata }, null, _instanceExtraInitializers);
            __esDecorate(this, null, _reviewLists_decorators, { kind: "method", name: "reviewLists", static: false, private: false, access: { has: obj => "reviewLists" in obj, get: obj => obj.reviewLists }, metadata: _metadata }, null, _instanceExtraInitializers);
            __esDecorate(this, null, _reviewCount_decorators, { kind: "method", name: "reviewCount", static: false, private: false, access: { has: obj => "reviewCount" in obj, get: obj => obj.reviewCount }, metadata: _metadata }, null, _instanceExtraInitializers);
            __esDecorate(this, null, _reviewRefresh_decorators, { kind: "method", name: "reviewRefresh", static: false, private: false, access: { has: obj => "reviewRefresh" in obj, get: obj => obj.reviewRefresh }, metadata: _metadata }, null, _instanceExtraInitializers);
            __esDecorate(this, null, _reviewPoll_decorators, { kind: "method", name: "reviewPoll", static: false, private: false, access: { has: obj => "reviewPoll" in obj, get: obj => obj.reviewPoll }, metadata: _metadata }, null, _instanceExtraInitializers);
            __esDecorate(this, null, _reviewChangeRequest_decorators, { kind: "method", name: "reviewChangeRequest", static: false, private: false, access: { has: obj => "reviewChangeRequest" in obj, get: obj => obj.reviewChangeRequest }, metadata: _metadata }, null, _instanceExtraInitializers);
            __esDecorate(this, null, _reviewDescription_decorators, { kind: "method", name: "reviewDescription", static: false, private: false, access: { has: obj => "reviewDescription" in obj, get: obj => obj.reviewDescription }, metadata: _metadata }, null, _instanceExtraInitializers);
            __esDecorate(this, null, _reviewChecks_decorators, { kind: "method", name: "reviewChecks", static: false, private: false, access: { has: obj => "reviewChecks" in obj, get: obj => obj.reviewChecks }, metadata: _metadata }, null, _instanceExtraInitializers);
            __esDecorate(this, null, _reviewThreads_decorators, { kind: "method", name: "reviewThreads", static: false, private: false, access: { has: obj => "reviewThreads" in obj, get: obj => obj.reviewThreads }, metadata: _metadata }, null, _instanceExtraInitializers);
            __esDecorate(this, null, _reviewThreadWrite_decorators, { kind: "method", name: "reviewThreadWrite", static: false, private: false, access: { has: obj => "reviewThreadWrite" in obj, get: obj => obj.reviewThreadWrite }, metadata: _metadata }, null, _instanceExtraInitializers);
            __esDecorate(this, null, _reviewSubmit_decorators, { kind: "method", name: "reviewSubmit", static: false, private: false, access: { has: obj => "reviewSubmit" in obj, get: obj => obj.reviewSubmit }, metadata: _metadata }, null, _instanceExtraInitializers);
            __esDecorate(this, null, _reviewDiff_decorators, { kind: "method", name: "reviewDiff", static: false, private: false, access: { has: obj => "reviewDiff" in obj, get: obj => obj.reviewDiff }, metadata: _metadata }, null, _instanceExtraInitializers);
            __esDecorate(this, null, _reviewCommits_decorators, { kind: "method", name: "reviewCommits", static: false, private: false, access: { has: obj => "reviewCommits" in obj, get: obj => obj.reviewCommits }, metadata: _metadata }, null, _instanceExtraInitializers);
            __esDecorate(this, null, _reviewText_decorators, { kind: "method", name: "reviewText", static: false, private: false, access: { has: obj => "reviewText" in obj, get: obj => obj.reviewText }, metadata: _metadata }, null, _instanceExtraInitializers);
            __esDecorate(this, null, _reviewViewed_decorators, { kind: "method", name: "reviewViewed", static: false, private: false, access: { has: obj => "reviewViewed" in obj, get: obj => obj.reviewViewed }, metadata: _metadata }, null, _instanceExtraInitializers);
            __esDecorate(this, null, _reviewSetViewed_decorators, { kind: "method", name: "reviewSetViewed", static: false, private: false, access: { has: obj => "reviewSetViewed" in obj, get: obj => obj.reviewSetViewed }, metadata: _metadata }, null, _instanceExtraInitializers);
            __esDecorate(this, null, _reviewMarkReady_decorators, { kind: "method", name: "reviewMarkReady", static: false, private: false, access: { has: obj => "reviewMarkReady" in obj, get: obj => obj.reviewMarkReady }, metadata: _metadata }, null, _instanceExtraInitializers);
            __esDecorate(this, null, _reviewMerge_decorators, { kind: "method", name: "reviewMerge", static: false, private: false, access: { has: obj => "reviewMerge" in obj, get: obj => obj.reviewMerge }, metadata: _metadata }, null, _instanceExtraInitializers);
            __esDecorate(this, null, _reviewRerunChecks_decorators, { kind: "method", name: "reviewRerunChecks", static: false, private: false, access: { has: obj => "reviewRerunChecks" in obj, get: obj => obj.reviewRerunChecks }, metadata: _metadata }, null, _instanceExtraInitializers);
            __esDecorate(this, null, _reviewRequestReviews_decorators, { kind: "method", name: "reviewRequestReviews", static: false, private: false, access: { has: obj => "reviewRequestReviews" in obj, get: obj => obj.reviewRequestReviews }, metadata: _metadata }, null, _instanceExtraInitializers);
            __esDecorate(this, null, _reviewReviewerCandidates_decorators, { kind: "method", name: "reviewReviewerCandidates", static: false, private: false, access: { has: obj => "reviewReviewerCandidates" in obj, get: obj => obj.reviewReviewerCandidates }, metadata: _metadata }, null, _instanceExtraInitializers);
            __esDecorate(this, null, _reviewUpdateBranch_decorators, { kind: "method", name: "reviewUpdateBranch", static: false, private: false, access: { has: obj => "reviewUpdateBranch" in obj, get: obj => obj.reviewUpdateBranch }, metadata: _metadata }, null, _instanceExtraInitializers);
            __esDecorate(this, null, _reviewStage_decorators, { kind: "method", name: "reviewStage", static: false, private: false, access: { has: obj => "reviewStage" in obj, get: obj => obj.reviewStage }, metadata: _metadata }, null, _instanceExtraInitializers);
            __esDecorate(this, null, _worktreeCleanup_decorators, { kind: "method", name: "worktreeCleanup", static: false, private: false, access: { has: obj => "worktreeCleanup" in obj, get: obj => obj.worktreeCleanup }, metadata: _metadata }, null, _instanceExtraInitializers);
            __esDecorate(this, null, _worktreeBases_decorators, { kind: "method", name: "worktreeBases", static: false, private: false, access: { has: obj => "worktreeBases" in obj, get: obj => obj.worktreeBases }, metadata: _metadata }, null, _instanceExtraInitializers);
            __esDecorate(this, null, _diffBases_decorators, { kind: "method", name: "diffBases", static: false, private: false, access: { has: obj => "diffBases" in obj, get: obj => obj.diffBases }, metadata: _metadata }, null, _instanceExtraInitializers);
            __esDecorate(this, null, _track_decorators, { kind: "method", name: "track", static: false, private: false, access: { has: obj => "track" in obj, get: obj => obj.track }, metadata: _metadata }, null, _instanceExtraInitializers);
            __esDecorate(this, null, _dismiss_decorators, { kind: "method", name: "dismiss", static: false, private: false, access: { has: obj => "dismiss" in obj, get: obj => obj.dismiss }, metadata: _metadata }, null, _instanceExtraInitializers);
            __esDecorate(this, null, _refresh_decorators, { kind: "method", name: "refresh", static: false, private: false, access: { has: obj => "refresh" in obj, get: obj => obj.refresh }, metadata: _metadata }, null, _instanceExtraInitializers);
            __esDecorate(this, null, _localDiff_decorators, { kind: "method", name: "localDiff", static: false, private: false, access: { has: obj => "localDiff" in obj, get: obj => obj.localDiff }, metadata: _metadata }, null, _instanceExtraInitializers);
            __esDecorate(this, null, _localCommits_decorators, { kind: "method", name: "localCommits", static: false, private: false, access: { has: obj => "localCommits" in obj, get: obj => obj.localCommits }, metadata: _metadata }, null, _instanceExtraInitializers);
            __esDecorate(this, null, _localText_decorators, { kind: "method", name: "localText", static: false, private: false, access: { has: obj => "localText" in obj, get: obj => obj.localText }, metadata: _metadata }, null, _instanceExtraInitializers);
            __esDecorate(this, null, _changeRequestChecks_decorators, { kind: "method", name: "changeRequestChecks", static: false, private: false, access: { has: obj => "changeRequestChecks" in obj, get: obj => obj.changeRequestChecks }, metadata: _metadata }, null, _instanceExtraInitializers);
            __esDecorate(this, null, _changeRequestCommits_decorators, { kind: "method", name: "changeRequestCommits", static: false, private: false, access: { has: obj => "changeRequestCommits" in obj, get: obj => obj.changeRequestCommits }, metadata: _metadata }, null, _instanceExtraInitializers);
            __esDecorate(this, null, _changeRequestDiff_decorators, { kind: "method", name: "changeRequestDiff", static: false, private: false, access: { has: obj => "changeRequestDiff" in obj, get: obj => obj.changeRequestDiff }, metadata: _metadata }, null, _instanceExtraInitializers);
            __esDecorate(this, null, _changeRequestText_decorators, { kind: "method", name: "changeRequestText", static: false, private: false, access: { has: obj => "changeRequestText" in obj, get: obj => obj.changeRequestText }, metadata: _metadata }, null, _instanceExtraInitializers);
            __esDecorate(this, null, _extensions_decorators, { kind: "method", name: "extensions", static: false, private: false, access: { has: obj => "extensions" in obj, get: obj => obj.extensions }, metadata: _metadata }, null, _instanceExtraInitializers);
            __esDecorate(this, null, _changesLens_decorators, { kind: "method", name: "changesLens", static: false, private: false, access: { has: obj => "changesLens" in obj, get: obj => obj.changesLens }, metadata: _metadata }, null, _instanceExtraInitializers);
            __esDecorate(this, null, _changeRequestViewed_decorators, { kind: "method", name: "changeRequestViewed", static: false, private: false, access: { has: obj => "changeRequestViewed" in obj, get: obj => obj.changeRequestViewed }, metadata: _metadata }, null, _instanceExtraInitializers);
            __esDecorate(this, null, _setFileViewed_decorators, { kind: "method", name: "setFileViewed", static: false, private: false, access: { has: obj => "setFileViewed" in obj, get: obj => obj.setFileViewed }, metadata: _metadata }, null, _instanceExtraInitializers);
            __esDecorate(this, null, _changeRequestReview_decorators, { kind: "method", name: "changeRequestReview", static: false, private: false, access: { has: obj => "changeRequestReview" in obj, get: obj => obj.changeRequestReview }, metadata: _metadata }, null, _instanceExtraInitializers);
            __esDecorate(this, null, _submitReview_decorators, { kind: "method", name: "submitReview", static: false, private: false, access: { has: obj => "submitReview" in obj, get: obj => obj.submitReview }, metadata: _metadata }, null, _instanceExtraInitializers);
            __esDecorate(this, null, _changeRequestReviewWrite_decorators, { kind: "method", name: "changeRequestReviewWrite", static: false, private: false, access: { has: obj => "changeRequestReviewWrite" in obj, get: obj => obj.changeRequestReviewWrite }, metadata: _metadata }, null, _instanceExtraInitializers);
            __esDecorate(this, null, _markReady_decorators, { kind: "method", name: "markReady", static: false, private: false, access: { has: obj => "markReady" in obj, get: obj => obj.markReady }, metadata: _metadata }, null, _instanceExtraInitializers);
            __esDecorate(this, null, _merge_decorators, { kind: "method", name: "merge", static: false, private: false, access: { has: obj => "merge" in obj, get: obj => obj.merge }, metadata: _metadata }, null, _instanceExtraInitializers);
            __esDecorate(this, null, _rerunChecks_decorators, { kind: "method", name: "rerunChecks", static: false, private: false, access: { has: obj => "rerunChecks" in obj, get: obj => obj.rerunChecks }, metadata: _metadata }, null, _instanceExtraInitializers);
            __esDecorate(this, null, _requestReviews_decorators, { kind: "method", name: "requestReviews", static: false, private: false, access: { has: obj => "requestReviews" in obj, get: obj => obj.requestReviews }, metadata: _metadata }, null, _instanceExtraInitializers);
            __esDecorate(this, null, _reviewerCandidates_decorators, { kind: "method", name: "reviewerCandidates", static: false, private: false, access: { has: obj => "reviewerCandidates" in obj, get: obj => obj.reviewerCandidates }, metadata: _metadata }, null, _instanceExtraInitializers);
            __esDecorate(this, null, _updateBranch_decorators, { kind: "method", name: "updateBranch", static: false, private: false, access: { has: obj => "updateBranch" in obj, get: obj => obj.updateBranch }, metadata: _metadata }, null, _instanceExtraInitializers);
            __esDecorate(this, null, _requestWorktree_decorators, { kind: "method", name: "requestWorktree", static: false, private: false, access: { has: obj => "requestWorktree" in obj, get: obj => obj.requestWorktree }, metadata: _metadata }, null, _instanceExtraInitializers);
            __esDecorate(this, null, _cancelWorktree_decorators, { kind: "method", name: "cancelWorktree", static: false, private: false, access: { has: obj => "cancelWorktree" in obj, get: obj => obj.cancelWorktree }, metadata: _metadata }, null, _instanceExtraInitializers);
            __esDecorate(this, null, _stopCreation_decorators, { kind: "method", name: "stopCreation", static: false, private: false, access: { has: obj => "stopCreation" in obj, get: obj => obj.stopCreation }, metadata: _metadata }, null, _instanceExtraInitializers);
            __esDecorate(this, null, _retryWorktree_decorators, { kind: "method", name: "retryWorktree", static: false, private: false, access: { has: obj => "retryWorktree" in obj, get: obj => obj.retryWorktree }, metadata: _metadata }, null, _instanceExtraInitializers);
            __esDecorate(this, null, _restoreWorktree_decorators, { kind: "method", name: "restoreWorktree", static: false, private: false, access: { has: obj => "restoreWorktree" in obj, get: obj => obj.restoreWorktree }, metadata: _metadata }, null, _instanceExtraInitializers);
            __esDecorate(this, null, _continueInProject_decorators, { kind: "method", name: "continueInProject", static: false, private: false, access: { has: obj => "continueInProject" in obj, get: obj => obj.continueInProject }, metadata: _metadata }, null, _instanceExtraInitializers);
            if (_metadata) Object.defineProperty(this, Symbol.metadata, { enumerable: true, configurable: true, writable: true, value: _metadata });
        }
        static inject = [
            'forge', 'forgeSession', 'sessionProjections', 'workingDirectory', 'fs', 'subprocess', 'sandbox', 'sandboxPolicy', 'agents',
        ];
        static Config = z.object({
            gitCommand: z.string().default('git'),
            gitTimeoutMs: z.number().default(10_000),
            graceMs: z.number().default(1_000),
            maxOutputBytes: z.number().default(1_048_576),
            readinessTimeoutMs: z.number().default(15_000),
            maxBranches: z.number().default(50),
            worktreePrefix: z.string().default('dsh-'),
            maxDiffBytes: z.number().default(8_388_608),
            maxUntrackedFiles: z.number().default(100),
            maxCachedDiffBytes: z.number().default(16_777_216),
            maxCommits: z.number().default(250),
            testPaths: z.array(z.string()).default([]),
            interfacePaths: z.array(z.string()).default([]),
            maxCachedReviewBytes: z.number().default(16_777_216),
            reviewRefreshMs: z.number().default(60_000),
            lensTimeoutMs: z.number().default(60_000),
            maxLensReadBytes: z.number().default(33_554_432),
            maxCachedLensBytes: z.number().default(4_194_304),
            maxAnnotationsPerFile: z.number().default(100),
            reviewListIntervalMs: z.number().default(120_000),
            reviewCountIntervalMs: z.number().default(300_000),
            reviewMaxBackoffMs: z.number().default(1_800_000),
            reviewPageSize: z.number().default(50),
        });
        home = __runInitializers(this, _instanceExtraInitializers);
        config;
        panels = new Map();
        worktreeStates;
        creations;
        patches;
        layers;
        reviews;
        lenses = new LensRegistry();
        lensResults;
        /** Review changes `forge/review-changed` announced per change request, which each panel entry reports. */
        reviewRevisions = new Map();
        states;
        viewerLists;
        /** The change request a review conversation's draft quotes, per Session, bound once its first message enters the inbox. */
        staged = new WeakMap();
        /** Review page streams of change requests shown in full, which a review change makes publish again. */
        reviewFollowers = new Set();
        stopPanels;
        stopStates;
        constructor(ctx, config) {
            super(ctx, 'forgePanel');
            const resolved = config;
            if (resolved.gitCommand.trim().length === 0)
                throw new Error('forge-panel: gitCommand must not be empty');
            for (const key of [
                'gitTimeoutMs', 'graceMs', 'maxOutputBytes', 'readinessTimeoutMs', 'reviewRefreshMs', 'lensTimeoutMs', 'reviewListIntervalMs',
                'reviewCountIntervalMs', 'reviewMaxBackoffMs',
            ]) {
                const value = resolved[key];
                if (!Number.isSafeInteger(value) || value <= 0 || value > MAX_TIMER_DELAY_MS) {
                    throw new Error(`forge-panel: ${key} must be a positive integer no greater than ${MAX_TIMER_DELAY_MS}`);
                }
            }
            for (const key of [
                'maxBranches', 'maxDiffBytes', 'maxUntrackedFiles', 'maxCachedDiffBytes', 'maxCommits', 'maxCachedReviewBytes', 'maxLensReadBytes',
                'maxCachedLensBytes', 'maxAnnotationsPerFile', 'reviewPageSize',
            ]) {
                if (!Number.isSafeInteger(resolved[key]) || resolved[key] <= 0)
                    throw new Error(`forge-panel: ${key} must be a positive integer`);
            }
            if (resolved.reviewMaxBackoffMs < Math.max(resolved.reviewListIntervalMs, resolved.reviewCountIntervalMs)) {
                throw new Error('forge-panel: reviewMaxBackoffMs must be at least reviewListIntervalMs and reviewCountIntervalMs');
            }
            // Generated names append hexadecimal digits, so the prefix followed by one digit must be a valid branch name.
            if (branchNameProblem(`${resolved.worktreePrefix}0`) !== null)
                throw new Error('forge-panel: worktreePrefix must start a valid Git branch name');
            for (const key of ['testPaths', 'interfacePaths']) {
                if (resolved[key].some(glob => glob.trim() === ''))
                    throw new Error(`forge-panel: ${key} entries must not be empty`);
            }
            this.layers = new FileLayers(resolved.testPaths, resolved.interfacePaths);
            this.home = ctx;
            this.config = resolved;
            this.patches = new PatchCache(resolved.maxCachedDiffBytes);
            this.reviews = new ReviewCache(resolved.maxCachedReviewBytes, resolved.reviewRefreshMs);
            this.lensResults = new LensCache(resolved.maxCachedLensBytes);
            ctx.effect(() => () => { this.lenses.close(); }, 'forge-panel: lens streams');
            this.stopPanels = ctx.effect(() => async () => {
                const panels = [...this.panels.values()];
                this.panels.clear();
                await Promise.allSettled(panels.map(panel => panel.dispose()));
            }, 'forge-panel: stop panels');
            this.stopStates = ctx.effect(() => async () => {
                await this.states?.dispose();
            }, 'forge-panel: stop change request states');
            this.viewerLists = new ViewerLists({
                sources: () => ctx.forge.viewerSources(),
                list: async (forge, query, signal) => await ctx.forge.listForViewer(forge, query, signal),
                count: async (forge, host, signal) => await ctx.forge.countForViewer(forge, host, signal),
                report: (error) => { ctx.logger.warn(`forge-panel: reading a review list failed: ${String(error)}`); },
            }, {
                listIntervalMs: resolved.reviewListIntervalMs,
                countIntervalMs: resolved.reviewCountIntervalMs,
                maxBackoffMs: resolved.reviewMaxBackoffMs,
                pageSize: resolved.reviewPageSize,
            });
            const viewerLists = this.viewerLists;
            ctx.effect(() => async () => { await viewerLists.dispose(); }, 'forge-panel: stop review lists');
        }
        async [Service.init]() {
            const ctx = this.home;
            const stateOwner = ctx.plugin({
                name: 'forge-panel-state',
                inject: ['sessionProjections'],
                apply: async (scope) => {
                    this.worktreeStates = await scope.sessionProjections.register(forgeWorktreeProjection);
                },
            });
            await stateOwner;
            // Inbox insertions, step proposals, and Session events read the worktree state, so they start once its reader is ready.
            this.creations = new WorktreeCreations(ctx, this.worktreeStates, this.config.worktreePrefix, (session) => {
                this.panels.get(session)?.updateWorktree();
            });
            const inbox = ctx.on('agent/inbox/inserted', ({ agent, message }) => {
                this.bindStaged(agent.session);
                this.holdTurn(agent, message);
            });
            const providers = ctx.on('forge/providers-changed', () => { this.viewerLists.sourcesChanged(); });
            const events = ctx.on('session/event', (session, event) => {
                this.panels.get(session)?.observe(event);
            });
            const reviewChanges = ctx.on('forge/review-changed', (ref) => { this.reviewChanged(ref); });
            const services = ctx.on('internal/service', (name) => {
                if (name !== 'worktrees')
                    return;
                for (const panel of this.panels.values())
                    panel.updateWorktree();
            });
            const { creations, stopPanels, stopStates } = this;
            ctx.effect(function* () {
                yield stateOwner.dispose;
                yield inbox;
                yield events;
                yield reviewChanges;
                yield providers;
                yield services;
                yield stopPanels;
                yield stopStates;
                yield creations.dispose;
            }, 'forge-panel: drain before releasing state');
        }
        /**
         * Stream the panel state of a Session: the current state first, then each
         * later state. Intermediate states may be skipped when the reader is slower
         * than the updates. The stream ends when `signal` aborts or the Remote stops.
         * @param session - Session to follow.
         * @param signal - ends the stream.
         * @returns panel states in publication order.
         */
        async *follow(session, signal) {
            yield* this.panelOf(session).follow(signal);
        }
        /**
         * Stream the last known state of every change request that a listed
         * Session the caller may read binds: the stored states first, then each
         * state a poll changes or a new binding reveals. Listing reads no Session
         * log: loaded Sessions report their bindings, others the cached Session
         * summary, and a Session without one shows nothing until it is opened.
         * Closed requests are polled at the idle cadence so reopening is observed. The
         * stream ends when `signal` aborts or the Remote stops.
         * @param signal - ends the stream.
         * @returns frames in publication order.
         * @throws when the Host lacks the Session query, projection cache, storage, or Session store service.
         */
        async *changeRequestStates(signal) {
            const access = this.ctx.get('remoteAccess');
            yield* this.changeRequestStatesHub().stream(id => access === undefined || access.allows({ kind: 'session', id }), signal);
        }
        /**
         * Stream the review page's lists of the signed-in user's open change requests on every host a provider lists them on:
         * the lists read so far first, then a frame after each read settles. Readers of one repository scope share one
         * reader, which reads every `reviewListIntervalMs` while some stream lasts and backs off after failed rounds up to
         * `reviewMaxBackoffMs`; nothing is read while no stream lasts. The stream ends when `signal` aborts or the Remote stops.
         * @param repository - one repository to list in, or null for every repository the user can read.
         * @param signal - ends the stream.
         * @returns frames, each complete.
         */
        async *reviewLists(repository, signal) {
            yield* this.viewerLists.lists(repository, signal);
        }
        /**
         * Stream the number of open change requests that ask the signed-in user for a review, summed over the hosts read:
         * the latest count first, then each change. It is read every `reviewCountIntervalMs` while some stream lasts, and a
         * list stream of every repository updates it as well. The stream ends when `signal` aborts or the Remote stops.
         * @param signal - ends the stream.
         * @returns frames, each complete.
         */
        async *reviewCount(signal) {
            yield* this.viewerLists.count(signal);
        }
        /**
         * Read every streamed review page list and the count again at once.
         * @param signal - request cancellation.
         */
        // oxlint-disable-next-line typescript/require-await -- async keeps a refused or cancelled request a rejection, as Remote callers expect
        async reviewRefresh(signal) {
            signal.throwIfAborted();
            this.viewerLists.refresh();
        }
        /**
         * Poll one change request the review page shows at once; its stream reports the result.
         * @param url - web URL of the change request.
         * @param signal - request cancellation.
         * @throws `forgePanel/unrecognized-url` when no provider serves the URL.
         */
        // oxlint-disable-next-line typescript/require-await -- async keeps a refused or cancelled request a rejection, as Remote callers expect
        async reviewPoll(url, signal) {
            signal.throwIfAborted();
            this.home.forge.refresh(this.served(url).ref);
        }
        /**
         * Stream one change request the review page shows in full: its latest polling result first, then each later result
         * and each review change `forge/review-changed` announces for it. The change request is polled through `ctx.forge`
         * while the stream lasts. Review page reads and actions name a change request by URL and need no Session binding, so
         * only callers that may use the Host's code host credentials reach them.
         * @param url - web URL of the change request.
         * @param signal - ends the stream.
         * @returns frames, each complete.
         * @throws `forgePanel/unrecognized-url` when no provider serves the URL.
         */
        async *reviewChangeRequest(url, signal) {
            signal.throwIfAborted();
            const { ref } = this.served(url);
            const key = changeRequestKey(ref);
            const reader = new Reader(signal);
            let update = this.home.forge.latest(ref) ?? null;
            let snapshot = update !== null && 'snapshot' in update ? update.snapshot : null;
            const emit = () => {
                const forge = this.home.forge.describe(ref.repository.forge) ?? null;
                reader.push({ url, ref, forge, update, snapshot, reviewRevision: this.reviewRevisions.get(key) ?? 0 });
            };
            const follower = { key, emit };
            this.reviewFollowers.add(follower);
            const stop = this.home.forge.watch(ref, (next) => {
                update = next;
                if ('snapshot' in next)
                    snapshot = next.snapshot;
                emit();
            });
            emit();
            try {
                yield* reader.frames();
            }
            finally {
                stop();
                this.reviewFollowers.delete(follower);
                reader.dispose();
            }
        }
        /**
         * Read the description and labels of a change request for the review page.
         * @param url - web URL of the change request.
         * @param signal - request cancellation.
         * @returns the description.
         * @throws `forgePanel/unrecognized-url` when no provider serves the URL; `forgePanel/description-failed` with the
         * host's reason when the host does not provide it.
         */
        async reviewDescription(url, signal) {
            signal.throwIfAborted();
            const result = await this.home.forge.readDescription(this.served(url).ref, signal);
            if ('code' in result)
                throw new RemoteError('forgePanel/description-failed', result.message, {});
            return result;
        }
        /**
         * Read every check of a change request the review page shows.
         * @param url - web URL of the change request.
         * @param headSha - head commit whose checks the page shows.
         * @param signal - request cancellation.
         * @returns the snapshot with every check.
         * @throws as {@link ForgePanelController.changeRequestChecks} does, with `forgePanel/unrecognized-url` in place of
         * `forgePanel/not-bound`.
         */
        async reviewChecks(url, headSha, signal) {
            signal.throwIfAborted();
            return await this.readChecks(this.served(url).ref, headSha, signal, () => { });
        }
        /**
         * Read the review threads of a change request the review page shows, at the head of its latest status.
         * @param url - web URL of the change request.
         * @param headSha - head commit the page shows.
         * @param fresh - whether to read from the host even when threads at this head and update time are kept.
         * @param signal - request cancellation.
         * @returns the threads at `headSha`.
         * @throws as {@link ForgePanelController.changeRequestReview} does, with `forgePanel/unrecognized-url` in place of
         * `forgePanel/not-bound`.
         */
        async reviewThreads(url, headSha, fresh, signal) {
            signal.throwIfAborted();
            return await this.readThreads(this.served(url), headSha, fresh, signal);
        }
        /**
         * Write to the review threads or the pending review of a change request the review page shows.
         * @param url - web URL of the change request.
         * @param write - the write and the head commit the user saw.
         * @param signal - request cancellation.
         * @returns whether the host took the write, as {@link ForgePanelController.changeRequestReviewWrite} does.
         * @throws `forgePanel/unrecognized-url` when no provider serves the URL; an error for an invalid write.
         */
        async reviewThreadWrite(url, write, signal) {
            signal.throwIfAborted();
            return await this.writeThreads(this.served(url).ref, write, signal);
        }
        /**
         * Publish a line comment or a completed review on a change request the review page shows.
         * @param url - web URL of the change request.
         * @param request - reviewed head, ranges, plain text, and explicit review decision.
         * @param signal - request cancellation.
         * @returns confirmed publication or a typed failure, as {@link ForgePanelController.submitReview} does.
         * @throws `forgePanel/unrecognized-url` when no provider serves the URL; an error for an invalid review.
         */
        async reviewSubmit(url, request, signal) {
            signal.throwIfAborted();
            return await this.publishReview(this.served(url).ref, request, signal);
        }
        /**
         * Read the changes of a change request the review page shows, or of consecutive commits of it.
         * @param url - web URL of the change request.
         * @param commits - consecutive commits of the change request, or null for all of it.
         * @param signal - request cancellation.
         * @returns the files and the commit they end at, without a local checkout count.
         * @throws as {@link ForgePanelController.changeRequestDiff} does, with `forgePanel/unrecognized-url` in place of
         * `forgePanel/not-bound`.
         */
        async reviewDiff(url, commits, signal) {
            signal.throwIfAborted();
            return await this.readDiff(this.served(url), commits, signal, async () => await Promise.resolve(null));
        }
        /**
         * List the commits of a change request the review page shows.
         * @param url - web URL of the change request.
         * @param signal - request cancellation.
         * @returns the commits, or null when the provider does not read commits.
         * @throws `forgePanel/unrecognized-url` when no provider serves the URL; `forgePanel/diff-failed` when the host does
         * not list them.
         */
        async reviewCommits(url, signal) {
            signal.throwIfAborted();
            const list = await this.home.forge.commits(this.served(url).ref, signal);
            if (list !== undefined && 'code' in list)
                throw readError(list);
            return list ?? null;
        }
        /**
         * Read one file of a change request's repository at a commit for the review page.
         * @param url - web URL of the change request.
         * @param commit - commit object name.
         * @param path - path relative to the repository root.
         * @param signal - request cancellation.
         * @returns the text.
         * @throws `forgePanel/unrecognized-url` when no provider serves the URL; `forgePanel/diff-too-large` or
         * `forgePanel/diff-failed` when the host does not provide the file.
         */
        async reviewText(url, commit, path, signal) {
            signal.throwIfAborted();
            const text = await this.home.forge.fileText(this.served(url).ref, commit, path, signal);
            if (typeof text !== 'string')
                throw readError(text);
            return text;
        }
        /**
         * Read the signed-in user's viewed marks on the files of a change request the review page shows.
         * @param url - web URL of the change request.
         * @param headSha - head commit of the shown diff.
         * @param signal - request cancellation.
         * @returns the marks, or null when the provider keeps no viewed marks.
         * @throws `forgePanel/unrecognized-url` when no provider serves the URL; `forgePanel/stale-head` or
         * `forgePanel/viewed-failed` as {@link ForgePanelController.changeRequestViewed} does.
         */
        async reviewViewed(url, headSha, signal) {
            signal.throwIfAborted();
            const result = await this.home.forge.viewedFiles(this.served(url).ref, headSha, signal);
            if (result === undefined)
                return null;
            if ('code' in result)
                throw new RemoteError(result.code === 'stale' ? 'forgePanel/stale-head' : 'forgePanel/viewed-failed', result.message, {});
            return result;
        }
        /**
         * Set or clear the signed-in user's viewed mark on one file of a change request the review page shows.
         * @param url - web URL of the change request.
         * @param request - the file, its mark, and the head commit of the shown diff.
         * @param signal - request cancellation.
         * @throws `forgePanel/unrecognized-url` when no provider serves the URL; the action errors of
         * {@link ForgePanelController.setFileViewed}.
         */
        async reviewSetViewed(url, request, signal) {
            signal.throwIfAborted();
            await this.writeViewed(this.served(url).ref, request, signal);
        }
        /**
         * Mark a draft change request the review page shows ready for review.
         * @param url - web URL of the change request.
         * @param signal - request cancellation.
         * @throws `forgePanel/unrecognized-url` when no provider serves the URL; `forgePanel/action-failed` or
         * `forgePanel/action-unknown` with the host's reason.
         */
        async reviewMarkReady(url, signal) {
            signal.throwIfAborted();
            const failure = await this.home.forge.markReady(this.served(url).ref, signal);
            if (failure !== undefined)
                throw actionError(failure);
        }
        /**
         * Merge a change request the review page shows while its head is still `headSha`.
         * @param url - web URL of the change request.
         * @param method - how the commits enter the base branch.
         * @param headSha - head commit the user confirmed.
         * @param signal - request cancellation.
         * @throws `forgePanel/unrecognized-url` when no provider serves the URL; `forgePanel/stale-head`,
         * `forgePanel/action-failed`, or `forgePanel/action-unknown` with the host's reason.
         */
        async reviewMerge(url, method, headSha, signal) {
            signal.throwIfAborted();
            const failure = await this.home.forge.merge(this.served(url).ref, { method, headSha }, signal);
            if (failure !== undefined)
                throw actionError(failure);
        }
        /**
         * Rerun the failed checks of a change request the review page shows.
         * @param url - web URL of the change request.
         * @param request - the head commit whose checks the user saw.
         * @param signal - request cancellation.
         * @throws `forgePanel/unrecognized-url` when no provider serves the URL; `forgePanel/stale-head`,
         * `forgePanel/action-failed`, or `forgePanel/action-unknown` with the host's reason.
         */
        async reviewRerunChecks(url, request, signal) {
            signal.throwIfAborted();
            const failure = await this.home.forge.rerunChecks(this.served(url).ref, request, signal);
            if (failure !== undefined)
                throw actionError(failure);
        }
        /**
         * Request reviews of a change request the review page shows from more reviewers.
         * @param url - web URL of the change request.
         * @param reviewers - the reviewers to ask, by kind and login.
         * @param signal - request cancellation.
         * @throws `forgePanel/unrecognized-url` when no provider serves the URL; `forgePanel/action-failed` or
         * `forgePanel/action-unknown` with the host's reason; an error without reviewers.
         */
        async reviewRequestReviews(url, reviewers, signal) {
            signal.throwIfAborted();
            await this.askReviews(this.served(url).ref, reviewers, signal);
        }
        /**
         * List accounts a review of a change request the review page shows can be requested from.
         * @param url - web URL of the change request.
         * @param query - text the login or name contains; empty for the host's suggestions.
         * @param signal - request cancellation.
         * @returns the accounts, the host's suggestions first.
         * @throws `forgePanel/unrecognized-url` when no provider serves the URL; `forgePanel/reviewers-failed` when the host
         * does not list them.
         */
        async reviewReviewerCandidates(url, query, signal) {
            signal.throwIfAborted();
            return await this.candidatesOf(this.served(url).ref, query, signal);
        }
        /**
         * Bring the base branch's new commits into the head branch of a change request the review page shows.
         * @param url - web URL of the change request.
         * @param method - merge or rebase.
         * @param headSha - head commit the user confirmed.
         * @param signal - request cancellation.
         * @throws `forgePanel/unrecognized-url` when no provider serves the URL; `forgePanel/stale-head`,
         * `forgePanel/action-failed`, or `forgePanel/action-unknown` with the host's reason.
         */
        async reviewUpdateBranch(url, method, headSha, signal) {
            signal.throwIfAborted();
            const failure = await this.home.forge.updateBranch(this.served(url).ref, { method, headSha }, signal);
            if (failure !== undefined)
                throw actionError(failure);
        }
        /**
         * Remember the change request a review conversation's draft quotes, or forget it with null. When the Session's next
         * message enters its inbox, the change request is bound to the Session with a `track` record before the turn starts;
         * a Session that already started is bound at its next message. The choice lives in memory until then.
         * @param session - the Session whose draft quotes the change request.
         * @param url - web URL of the change request, or null.
         * @param signal - request cancellation.
         * @throws `forgePanel/unrecognized-url` when no provider serves the URL.
         */
        // oxlint-disable-next-line typescript/require-await -- async keeps a refused or cancelled request a rejection, as Remote callers expect
        async reviewStage(session, url, signal) {
            signal.throwIfAborted();
            if (url === null) {
                this.staged.delete(session);
                return;
            }
            this.served(url);
            this.staged.set(session, url);
        }
        /**
         * Read or await the worktree service's archive cleanup of the Session's checkout.
         * @param session - Session whose cleanup is visible to the caller.
         * @param revision - null reads now; a matching revision waits for completion.
         * @returns the cleanup state, or null without a worktree service, an attempt, or a current revision.
         */
        async worktreeCleanup(session, revision) {
            return await this.home.get('worktrees')?.cleanupOf(session, revision) ?? null;
        }
        /**
         * List the branches that can start a worktree of the Session's current checkout: the checked-out branch, each
         * remote's default branch, other local branches, and each remote's other remote-tracking branches, remotes in the
         * order the panel recognizes code hosts.
         * @param session - Session whose checkout is read.
         * @param query - text the branch names must contain, ignoring case; empty for every branch.
         * @param signal - request cancellation.
         * @returns the branches, at most `maxBranches` local branches and `maxBranches` per remote, most recently committed first.
         * @throws `forgePanel/not-a-checkout` outside a checkout; the Git error when Git fails or the listed refs exceed `maxDiffBytes`.
         */
        async worktreeBases(session, query, signal) {
            signal.throwIfAborted();
            const inspection = await this.checkoutOf(session, signal);
            // A search can match any branch, so every ref is listed; a repository's refs can far exceed other short Git output.
            const git = gitIn(this.home, { ...this.config, maxOutputBytes: this.config.maxDiffBytes }, session, inspection.checkout.root, signal);
            const refs = await git('worktree-bases', ['for-each-ref', '--sort=-committerdate', '--format=%(refname)%00%(symref)', ...BASE_REF_PREFIXES]);
            return parseWorktreeBases(refs.stdout, inspection.checkout.branch, remoteOrder(inspection.upstream, inspection.remotes), query, this.config.maxBranches, remote => remoteRepository(remote, url => this.home.forge.repositoryFromRemote(url)));
        }
        /**
         * List the branches the `branch` scope of the Session's current checkout can compare with.
         * @param session - Session whose checkout is read.
         * @param query - text the branch names must contain, ignoring case; empty for every branch.
         * @param signal - request cancellation.
         * @returns the automatic fork point and at most `maxBranches` remote-tracking and local branches each,
         * most recently committed first, without the checked-out branch.
         * @throws `forgePanel/not-a-checkout` outside a checkout; the Git error when Git fails or the listed refs exceed `maxDiffBytes`.
         */
        async diffBases(session, query, signal) {
            signal.throwIfAborted();
            const inspection = await this.checkoutOf(session, signal);
            // A search can match any branch, so every ref is listed; a repository's refs can far exceed other short Git output.
            const git = gitIn(this.home, { ...this.config, maxOutputBytes: this.config.maxDiffBytes }, session, inspection.checkout.root, signal);
            return await baseBranches(git, inspection, this.worktreeState(session).created, query, this.config.maxBranches);
        }
        /* oxlint-disable typescript/require-await -- async keeps a refused or cancelled request a rejection, as Remote callers expect */
        /**
         * Bind a change request to a Session by URL, or restore a dismissed binding.
         * @param session - Session that receives the binding.
         * @param url - web URL of the change request.
         * @param signal - request cancellation.
         * @throws `forgePanel/unrecognized-url` when no registered provider serves the URL.
         */
        async track(session, url, signal) {
            signal.throwIfAborted();
            if (this.home.forge.changeRequestFromUrl(url) === undefined) {
                throw new RemoteError('forgePanel/unrecognized-url', 'No code host provider recognizes the change request URL', {});
            }
            this.home.forgeSession.track(session, url);
        }
        /**
         * Hide a visible binding of a Session; other URLs leave the Session unchanged.
         * @param session - Session that owns the binding.
         * @param url - web URL of the change request.
         * @param signal - request cancellation.
         */
        async dismiss(session, url, signal) {
            signal.throwIfAborted();
            this.home.forgeSession.dismiss(session, url);
        }
        /**
         * Reinspect a followed Session's checkout, probe sign-in again, and poll its
         * change requests at once; an unfollowed Session is unchanged.
         * @param session - Session whose panel refreshes.
         * @param signal - request cancellation.
         * @returns settles once the inspection and the sign-in probe have ended; poll results reach the panel stream later.
         */
        async refresh(session, signal) {
            signal.throwIfAborted();
            await this.panels.get(session)?.refresh();
        }
        /**
         * Read the changes one scope covers in the checkout of the Session's
         * current directory, with Git using the Session's sandbox policy.
         * @param session - Session whose checkout is read.
         * @param scope - which changes to read.
         * @param signal - request cancellation.
         * @returns the files, the base of the `branch` scope, and the untracked files left out.
         * @throws `forgePanel/not-a-checkout` outside a checkout; `forgePanel/base-missing` when the base branch
         * chosen for the `branch` scope does not exist; `forgePanel/no-fork-point` for the `branch` scope without
         * a fork point; `forgePanel/commits-missing` when chosen commits are not between the fork point and HEAD in order;
         * `forgePanel/commits-not-linear` when a chosen commit's first parent is not the commit listed before it;
         * `forgePanel/filter-config-failed` when filter configuration cannot be read completely, before
         * any comparison; `forgePanel/diff-too-large` over `maxDiffBytes`; the Git error when Git fails.
         */
        async localDiff(session, scope, signal) {
            signal.throwIfAborted();
            const inspection = await this.checkoutOf(session, signal);
            const root = inspection.checkout.root;
            const git = gitIn(this.home, this.config, session, root, signal);
            const created = this.worktreeState(session).created;
            const fork = scope.kind !== 'branch' ? null
                : await diffing(scope.base === null ? forkPoint(git, inspection, created) : chosenForkPoint(git, scope.base));
            return await diffing(localDiff(this.home, this.config, session, root, fork, scope, this.layers, signal));
        }
        /**
         * List the commits of the `branch` scope of the Session's current checkout, which the changes view can show one or
         * several of instead of the whole scope.
         * @param session - Session whose checkout is read.
         * @param base - the base ref of the `branch` scope, or null for its automatic fork point.
         * @param signal - request cancellation.
         * @returns the newest `maxCommits` commits between the fork point and HEAD, oldest first, and HEAD's commit.
         * @throws `forgePanel/not-a-checkout` outside a checkout; `forgePanel/base-missing` when the base branch does not
         * exist; `forgePanel/no-fork-point` without a fork point; the Git error when Git fails or the listing exceeds `maxDiffBytes`.
         */
        async localCommits(session, base, signal) {
            signal.throwIfAborted();
            const inspection = await this.checkoutOf(session, signal);
            const git = gitIn(this.home, { ...this.config, maxOutputBytes: this.config.maxDiffBytes }, session, inspection.checkout.root, signal);
            const created = this.worktreeState(session).created;
            const fork = await diffing(base === null ? forkPoint(git, inspection, created) : chosenForkPoint(git, base));
            if (fork === null)
                throw new RemoteError('forgePanel/no-fork-point', 'The checkout has no fork point to compare its branch with', {});
            return await localCommits(git, fork, this.config.maxCommits);
        }
        /**
         * Read the new side of one changed file in a scope, which supplies the
         * unchanged lines between its hunks: the index for `staged`, the last chosen commit for chosen commits of
         * the `branch` scope, else the working tree.
         * @param session - Session whose checkout is read.
         * @param scope - the scope the diff was read in.
         * @param path - path relative to the checkout's top-level directory, as the diff names it.
         * @param signal - request cancellation.
         * @returns the text.
         * @throws `forgePanel/not-a-checkout` outside a checkout; `forgePanel/diff-too-large` over `maxDiffBytes`;
         * `forgePanel/commits-missing` for a chosen commit that is not a full object name; an error for a path outside
         * the checkout, binary content, or a failed read.
         */
        async localText(session, scope, path, signal) {
            signal.throwIfAborted();
            const inspection = await this.checkoutOf(session, signal);
            return await diffing(localText(this.home, this.config, session, inspection.checkout.root, scope, path, signal));
        }
        /**
         * Load complete checks for the change request whose list the user opened.
         * @param session - Session retaining the visible binding.
         * @param url - binding URL.
         * @param headSha - commit displayed by the card; a different head rejects the result.
         * @param signal - cancellation when the list closes.
         * @returns the complete snapshot at the displayed head.
         * @throws `forgePanel/not-bound` for an invisible binding, `forgePanel/stale-head` for a moved head,
         * or `forgePanel/checks-failed` when the provider cannot complete the read.
         */
        async changeRequestChecks(session, url, headSha, signal) {
            signal.throwIfAborted();
            return await this.readChecks(this.bound(session, url).ref, headSha, signal, () => { this.bound(session, url); });
        }
        /**
         * List the commits of a change request of a Session at its current head, which the changes view can show one or
         * several of instead of the whole change request.
         * @param session - Session the change request is bound to.
         * @param url - binding URL of the change request.
         * @param signal - request cancellation.
         * @returns the commits oldest first with the head they were read at, or null when the provider does not read commits.
         * @throws `forgePanel/not-bound` unless the URL is a visible binding of the Session that a provider serves;
         * `forgePanel/diff-failed` when the host does not list them.
         */
        async changeRequestCommits(session, url, signal) {
            signal.throwIfAborted();
            const list = await this.home.forge.commits(this.bound(session, url).ref, signal);
            if (list !== undefined && 'code' in list)
                throw readError(list);
            return list ?? null;
        }
        /**
         * Read the changes of a change request of a Session as its code host
         * computes them, with each file's layer following the root `.gitattributes`
         * of the commit the diff ends at. Without `commits` the diff covers the change
         * request at the head commit of its latest status; a patch already read at the
         * same head commit and base branch is reused from memory with its attributes, for
         * any Session, until `maxCachedDiffBytes` evicts it. With `commits`, it covers those
         * commits, from the first one's first parent to the last, and is read every time.
         * @param session - Session the change request is bound to.
         * @param url - binding URL of the change request.
         * @param commits - consecutive commits of the change request, or null for all of it.
         * @param signal - request cancellation.
         * @returns the files, the commit they end at, each file's web page, and the commits the checkout has beyond the head.
         * @throws `forgePanel/not-bound` unless the URL is a visible binding of the Session that a provider serves;
         * `forgePanel/commits-missing` when chosen commits are not among the change request's commits in order;
         * `forgePanel/commits-not-linear` when a chosen commit's first parent is not the commit listed before it;
         * `forgePanel/stale-head` without `commits` when the head moved past the latest status, which is then polled again;
         * `forgePanel/diff-too-large` when the host or its provider refuses the diff over a size limit;
         * `forgePanel/diff-failed` before its status was read, for a first chosen commit without a parent, and when the host
         * does not provide the commits, the diff, or an existing `.gitattributes` otherwise.
         */
        async changeRequestDiff(session, url, commits, signal) {
            signal.throwIfAborted();
            return await this.readDiff(this.bound(session, url), commits, signal, async (headBranch, headSha) => {
                try {
                    return await aheadOf(gitIn(this.home, this.config, session, this.home.workingDirectory.get(session), signal), headBranch, headSha);
                }
                catch (_error) {
                    // The count only adds a notice; without Git the view still shows the host's diff.
                    return null;
                }
            });
        }
        /**
         * Read one file of a change request's repository at a commit, which
         * supplies the unchanged lines between the hunks of its diff.
         * @param session - Session the change request is bound to.
         * @param url - binding URL of the change request.
         * @param commit - commit object name, the head commit of the diff.
         * @param path - path relative to the repository root.
         * @param signal - request cancellation.
         * @returns the text.
         * @throws `forgePanel/not-bound` unless the URL is a visible binding of the Session that a provider serves;
         * `forgePanel/diff-too-large` when the host or its provider refuses the file over a size limit;
         * `forgePanel/diff-failed` when the host does not provide the file otherwise.
         */
        async changeRequestText(session, url, commit, path, signal) {
            signal.throwIfAborted();
            const text = await this.home.forge.fileText(this.bound(session, url).ref, commit, path, signal);
            if (typeof text !== 'string')
                throw readError(text);
            return text;
        }
        /**
         * Register a filter lens as an effect on the calling fiber. The changes views list it while it is registered; ending
         * the registration aborts its running classifications and waits for them.
         * @param lens - the lens.
         * @returns the disposer that unregisters the lens and waits for its classifications to stop.
         * @throws when another registration holds `lens.id`.
         */
        registerLens(lens) {
            const dispose = this.ctx.effect(() => this.lenses.add(lens), 'forge-panel: lens');
            return async () => { await dispose(); };
        }
        /**
         * Stream the facts every changes view reads about the panel's extensions: the current facts first, then the facts
         * after each lens registration or withdrawal. The stream ends when `signal` aborts or the Remote stops.
         * @param signal - ends the stream.
         * @returns the registered lenses and the annotation limit, in publication order.
         */
        async *extensions(signal) {
            for await (const lenses of this.lenses.follow(signal))
                yield { lenses, maxAnnotationsPerFile: this.config.maxAnnotationsPerFile };
        }
        /**
         * Classify the files a changes view of a Session shows with one registered lens: progress frames while the lens
         * runs, then the files it keeps. Results for the same files, lens, and lens version are reused from memory until
         * `maxCachedLensBytes` evicts them. Local changes are read with the Session's permissions; a change request's files
         * are those `changeRequestDiff` reads.
         * @param session - Session whose checkout or binding the view shows.
         * @param request - the view's source, the version of the files it shows, and the lens.
         * @param signal - ends the classification.
         * @returns progress frames, then one result frame.
         * @throws `forgePanel/lens-missing` while no lens holds the identity or once its registration ends;
         * `forgePanel/lens-stale` before a change request's status was read, when the files differ from `request.version`, and
         * when local files changed while the lens ran;
         * `forgePanel/lens-failed` when the lens fails, runs past `lensTimeoutMs`, reads past `maxLensReadBytes`, or answers
         * over `maxCachedLensBytes`; the errors of `localDiff` and `changeRequestDiff` for the files.
         */
        async *changesLens(session, request, signal) {
            signal.throwIfAborted();
            const registration = this.lenses.get(request.lens);
            if (registration === undefined)
                throw new RemoteError('forgePanel/lens-missing', `No lens "${request.lens}" is registered`, {});
            const subject = await this.lensSubject(session, request.source, signal);
            // The registration may have ended while the files were read; its lens neither runs nor answers from memory then.
            signal.throwIfAborted();
            if (registration.lifetime.aborted)
                throw new RemoteError('forgePanel/lens-missing', `No lens "${request.lens}" is registered`, {});
            if (lensVersion(subject.files) !== request.version) {
                throw new RemoteError('forgePanel/lens-stale', 'The changes were read again since the view showed them', {});
            }
            const key = JSON.stringify([subject.key, request.version, request.lens, registration.lens.version]);
            const kept = this.lensResults.get(key);
            if (kept !== undefined) {
                yield { kind: 'result', files: kept };
                return;
            }
            const limits = {
                timeoutMs: this.config.lensTimeoutMs, maxReadBytes: this.config.maxLensReadBytes, maxResultBytes: this.config.maxCachedLensBytes,
            };
            try {
                for await (const frame of lensFrames(progress => runLens(registration, subject, limits, signal, progress))) {
                    if (frame.kind === 'result') {
                        // Local files can change while the lens reads them; a result about other contents is neither kept nor sent.
                        if (request.source.kind === 'local') {
                            const now = await this.lensSubject(session, request.source, signal);
                            if (lensVersion(now.files) !== request.version) {
                                throw new RemoteError('forgePanel/lens-stale', 'The changes moved while the lens read them', {});
                            }
                        }
                        this.lensResults.set(key, frame.files);
                    }
                    yield frame;
                }
            }
            catch (error) {
                if (error instanceof LensWithdrawn)
                    throw new RemoteError('forgePanel/lens-missing', error.message, {});
                if (error instanceof LensFailed)
                    throw new RemoteError('forgePanel/lens-failed', error.message, {});
                throw error;
            }
        }
        /**
         * Read the signed-in user's viewed marks on the files of a change request of a Session, which the host keeps for the
         * whole change request.
         * @param session - Session the change request is bound to.
         * @param url - binding URL of the change request.
         * @param headSha - head commit of the shown diff; marks read at another head are refused.
         * @param signal - request cancellation.
         * @returns the marks at `headSha`, or null when the provider keeps no viewed marks.
         * @throws `forgePanel/not-bound` unless the URL is a visible binding of the Session that a provider serves;
         * `forgePanel/stale-head` when the head moved past `headSha`, which is then polled again; `forgePanel/viewed-failed`
         * when the host does not provide the marks otherwise.
         */
        async changeRequestViewed(session, url, headSha, signal) {
            signal.throwIfAborted();
            const result = await this.home.forge.viewedFiles(this.bound(session, url).ref, headSha, signal);
            if (result === undefined)
                return null;
            if ('code' in result) {
                throw new RemoteError(result.code === 'stale' ? 'forgePanel/stale-head' : 'forgePanel/viewed-failed', result.message, {});
            }
            return result;
        }
        /**
         * Set or clear the signed-in user's viewed mark on one file of a change request of a Session.
         * @param session - Session the change request is bound to.
         * @param url - binding URL of the change request.
         * @param request - the file, its mark, and the head commit of the shown diff.
         * @param signal - request cancellation.
         * @throws `forgePanel/not-bound` unless the URL is a visible binding of the Session that a provider serves;
         * `forgePanel/stale-head` when the head moved past `request.headSha`; `forgePanel/action-failed` with the host's
         * reason when the host refuses, cannot be reached, or keeps no viewed marks; `forgePanel/action-unknown` when the host
         * did not confirm whether it saved the mark.
         */
        async setFileViewed(session, url, request, signal) {
            signal.throwIfAborted();
            await this.writeViewed(this.bound(session, url).ref, request, signal);
        }
        /**
         * Read the review threads of a change request of a Session at the head commit of its displayed diff. Threads read
         * at the same head commit and update time are reused from memory, for any Session, until they are
         * `reviewRefreshMs` old, `maxCachedReviewBytes` evicts them, or a review write through this panel drops them; a read
         * again after that age, or a `fresh` read, shows threads resolved elsewhere since, which do not change a GitHub pull
         * request's update time.
         * @param session - Session the change request is bound to.
         * @param url - binding URL of the change request.
         * @param headSha - head commit of the displayed diff.
         * @param fresh - whether to read from the host even when threads at this head and update time are kept, as after the
         * reader refreshes the view; the result replaces the kept threads.
         * @param signal - request cancellation.
         * @returns the threads at `headSha`, with `current` positions numbering the files of that diff.
         * @throws `forgePanel/not-bound` unless the URL is a visible binding of the Session that a provider serves;
         * `forgePanel/stale-head` when the latest status or the host names another head, which a host answer polls again;
         * `forgePanel/review-unsupported` when the provider cannot read reviews; `forgePanel/review-failed` before the
         * status was read and when the host does not provide the threads otherwise.
         */
        async changeRequestReview(session, url, headSha, fresh, signal) {
            signal.throwIfAborted();
            return await this.readThreads(this.bound(session, url), headSha, fresh, signal);
        }
        /**
         * Publish a line comment or completed review for a visible Session binding. The threads kept for the change request
         * are dropped once the host answers, so the next read shows the comments.
         * @param session - Session retaining the change request.
         * @param url - visible binding URL.
         * @param request - reviewed head, ranges, plain text, and explicit review decision.
         * @param signal - request cancellation.
         * @returns confirmed publication or a typed failure; unknown outcomes require reconciliation on the host.
         */
        async submitReview(session, url, request, signal) {
            signal.throwIfAborted();
            return await this.publishReview(this.bound(session, url).ref, request, signal);
        }
        /**
         * Write to the review threads or the pending review of a change request of a Session while its head is still the
         * head the user saw. The threads kept for the change request are dropped once the host answers, so the next read
         * shows the write, which a resolve does not show through a GitHub pull request's update time.
         * @param session - Session the change request is bound to.
         * @param url - binding URL of the change request.
         * @param write - the write and the head commit of the threads the user saw.
         * @param signal - request cancellation.
         * @returns whether the host took the write; `stale` once the head moved, which polls the change request again, and
         * `unknown` when the outcome must be checked on the host before the write is tried again.
         * @throws `forgePanel/not-bound` unless the URL is a visible binding of the Session that a provider serves; an error
         * for a write without text, a head that is not a commit object name, or an invalid line range.
         */
        async changeRequestReviewWrite(session, url, write, signal) {
            signal.throwIfAborted();
            return await this.writeThreads(this.bound(session, url).ref, write, signal);
        }
        /**
         * Mark a draft change request of a Session ready for review; the change
         * request is polled again once the host answers.
         * @param session - Session the change request is bound to.
         * @param url - binding URL of the change request.
         * @param signal - request cancellation.
         * @throws `forgePanel/not-bound` unless the URL is a visible binding of the Session that a provider serves;
         * `forgePanel/action-failed` with the host's reason when the host refuses or cannot be reached.
         */
        async markReady(session, url, signal) {
            signal.throwIfAborted();
            const failure = await this.home.forge.markReady(this.bound(session, url).ref, signal);
            if (failure !== undefined)
                throw actionError(failure);
        }
        /**
         * Merge a change request of a Session while its head is still `headSha`;
         * the change request is polled again once the host answers.
         * @param session - Session the change request is bound to.
         * @param url - binding URL of the change request.
         * @param method - how the commits enter the base branch.
         * @param headSha - head commit the user confirmed.
         * @param signal - request cancellation.
         * @throws `forgePanel/not-bound` unless the URL is a visible binding of the Session that a provider serves;
         * `forgePanel/stale-head` when the head moved past `headSha`; `forgePanel/action-failed` with the host's
         * reason when the host refuses otherwise or cannot be reached.
         */
        async merge(session, url, method, headSha, signal) {
            signal.throwIfAborted();
            const failure = await this.home.forge.merge(this.bound(session, url).ref, { method, headSha }, signal);
            if (failure !== undefined)
                throw actionError(failure);
        }
        /**
         * Rerun the failed checks of a change request of a Session while its head is still the commit whose checks the user
         * saw; the change request is polled again once the host answers.
         * @param session - Session the change request is bound to.
         * @param url - binding URL of the change request.
         * @param request - the head commit whose checks the user saw.
         * @param signal - request cancellation.
         * @throws `forgePanel/not-bound` unless the URL is a visible binding of the Session that a provider serves;
         * `forgePanel/stale-head` when the head moved past `request.headSha`; `forgePanel/action-failed` with the host's
         * reason when the host refuses, cannot be reached, or reruns no checks; `forgePanel/action-unknown` when the host did
         * not confirm whether it started the rerun.
         */
        async rerunChecks(session, url, request, signal) {
            signal.throwIfAborted();
            const failure = await this.home.forge.rerunChecks(this.bound(session, url).ref, request, signal);
            if (failure !== undefined)
                throw actionError(failure);
        }
        /**
         * Request reviews of a change request of a Session from more reviewers; the change request is polled again once the
         * host answers.
         * @param session - Session the change request is bound to.
         * @param url - binding URL of the change request.
         * @param reviewers - the reviewers to ask, by kind and login.
         * @param signal - request cancellation.
         * @throws `forgePanel/not-bound` unless the URL is a visible binding of the Session that a provider serves;
         * `forgePanel/action-failed` with the host's reason when the host refuses, cannot be reached, or requests no reviews;
         * `forgePanel/action-unknown` when the host did not confirm whether it requested the reviews.
         */
        async requestReviews(session, url, reviewers, signal) {
            signal.throwIfAborted();
            await this.askReviews(this.bound(session, url).ref, reviewers, signal);
        }
        /**
         * List accounts a review of a change request of a Session can be requested from.
         * @param session - Session the change request is bound to.
         * @param url - binding URL of the change request.
         * @param query - text the login or name contains; empty for the host's suggestions and first accounts.
         * @param signal - request cancellation.
         * @returns the accounts, the host's suggestions first.
         * @throws `forgePanel/not-bound` unless the URL is a visible binding of the Session that a provider serves;
         * `forgePanel/reviewers-failed` when the host does not list them.
         */
        async reviewerCandidates(session, url, query, signal) {
            signal.throwIfAborted();
            return await this.candidatesOf(this.bound(session, url).ref, query, signal);
        }
        /**
         * Bring the base branch's new commits into the head branch of a change request of a Session while its head is still
         * `headSha`; the change request is polled again once the host answers.
         * @param session - Session the change request is bound to.
         * @param url - binding URL of the change request.
         * @param method - merge commit or rebase.
         * @param headSha - head commit the user confirmed.
         * @param signal - request cancellation.
         * @throws `forgePanel/not-bound` unless the URL is a visible binding of the Session that a provider serves;
         * `forgePanel/stale-head` when the head moved past `headSha`; `forgePanel/action-failed` with the host's reason when
         * the host refuses, cannot be reached, or updates no branches; `forgePanel/action-unknown` when the host did not
         * confirm whether it started the update.
         */
        async updateBranch(session, url, method, headSha, signal) {
            signal.throwIfAborted();
            const failure = await this.home.forge.updateBranch(this.bound(session, url).ref, { method, headSha }, signal);
            if (failure !== undefined)
                throw actionError(failure);
        }
        /**
         * Ask for a new worktree before the Session's first turn, replacing an open
         * request and forgetting a failed attempt. While the next message waits in
         * the inbox, or else at the first step proposal, the panel creates the
         * branch `name`, or a generated branch per attempt when it is null, from
         * `from`, or from HEAD of the current checkout when it is null, and enters
         * its checkout; a remote-tracking `from` is fetched first. A message that
         * already waits after a failed or stopped attempt keeps waiting for
         * {@link ForgePanelController.retryWorktree}.
         * @param session - Session without a started turn.
         * @param from - full name of a local or remote-tracking base branch, or null for HEAD.
         * @param name - new branch name, or null to generate one per attempt.
         * @param signal - request cancellation.
         * @throws `forgePanel/invalid-branch` when `from` is empty; `forgePanel/invalid-name` when `name` breaks
         * a branch-name rule; `forgePanel/branch-exists` when the checkout has a local branch named `name`;
         * `forgePanel/not-a-checkout` when a name is checked outside a checkout; `forgePanel/worktrees-unavailable`
         * without a worktree service; `forgePanel/session-started` after a turn started or the worktree was
         * created; `forgePanel/session-busy` while the worktree is being created.
         */
        async requestWorktree(session, from, name, signal) {
            signal.throwIfAborted();
            if (from?.length === 0)
                throw new RemoteError('forgePanel/invalid-branch', 'The base branch name is empty', {});
            this.editableWorktree(session);
            if (name !== null) {
                await this.checkBranchName(session, name, signal);
                // The Session may have started or begun a creation while Git answered.
                this.editableWorktree(session);
            }
            this.creations.forget(session);
            appendPluginRecord(session, WORKTREE_RECORD, { action: 'request', from, ...name === null ? {} : { name } });
            this.creations.recheck(session);
        }
        /**
         * Withdraw the open worktree request of a Session with its failed attempt,
         * which lets a waiting message go on in the current checkout; without a
         * request the Session is unchanged. Withdrawing needs no worktree service.
         * @param session - Session without a started turn.
         * @param signal - request cancellation.
         * @throws `forgePanel/session-started` after a turn started or the worktree was created;
         * `forgePanel/session-busy` while the worktree is being created.
         */
        async cancelWorktree(session, signal) {
            signal.throwIfAborted();
            if (this.changeableWorktree(session).request === null)
                return;
            this.creations.forget(session);
            appendPluginRecord(session, WORKTREE_RECORD, { action: 'cancel' });
            this.creations.recheck(session);
        }
        /**
         * Stop the creation a message of the Session waits for; the message keeps
         * waiting with the request still open. Without such a creation the Session
         * is unchanged.
         * @param session - Session whose creation stops.
         * @param signal - request cancellation.
         */
        async stopCreation(session, signal) {
            signal.throwIfAborted();
            this.creations.stop(session);
        }
        /**
         * Make another attempt, on the requested branch name or a new generated
         * one, at the worktree a message of the Session waits for after a failed or
         * stopped attempt.
         * @param session - Session whose message waits.
         * @param fetch - false skips fetching a remote-tracking base branch for this attempt, which then starts from the
         * commit last fetched.
         * @param signal - request cancellation.
         * @throws `forgePanel/not-waiting` when no message waits or an attempt is running.
         */
        async retryWorktree(session, fetch, signal) {
            signal.throwIfAborted();
            if (!this.creations.retry(session, fetch)) {
                throw new RemoteError('forgePanel/not-waiting', 'No message waits for another attempt at the worktree', {});
            }
        }
        /**
         * Check out the created worktree of a Session again at its recorded
         * directory when that directory is gone: its branch when the branch still
         * exists, otherwise a new branch of the same name at the base commit. Changes
         * that were never committed are not recovered. Runs as Agent maintenance,
         * inside the wait of a message that waits for the restoration, which then
         * goes on; without a missing directory the Session is unchanged.
         * @param session - Session whose worktree directory is gone.
         * @param signal - request cancellation, which aborts the restoration.
         * @throws `forgePanel/no-worktree` without a created worktree; `forgePanel/worktrees-unavailable`
         * without a worktree service; `forgePanel/session-busy` while the Session's Agent is not loaded or
         * has other work; `forgePanel/restore-failed` when Git fails.
         */
        async restoreWorktree(session, signal) {
            signal.throwIfAborted();
            const created = this.createdWorktree(session);
            const worktrees = this.home.get('worktrees');
            if (worktrees === undefined)
                throw new RemoteError('forgePanel/worktrees-unavailable', 'No worktree service is mounted', {});
            await this.maintain(session, async (agent, work) => {
                const operation = AbortSignal.any([signal, work]);
                try {
                    await this.creations.restore(agent, worktrees, created, operation, () => { this.panels.get(session)?.restored(); }, async (check) => await missingWorktree(this.home, this.config, session, this.worktreeState(session), created.path, check) === null);
                }
                catch (error) {
                    operation.throwIfAborted();
                    throw new RemoteError('forgePanel/restore-failed', messageOf(error), {}, { cause: error });
                }
            });
            this.panels.get(session)?.reinspect();
        }
        /**
         * Move a Session from its created worktree to the source checkout the
         * worktree came from; the Session no longer works in the worktree. Runs as
         * Agent maintenance, inside the wait of a message that waits for the removed
         * worktree, which then goes on.
         * @param session - Session with a created worktree.
         * @param signal - request cancellation.
         * @throws `forgePanel/no-worktree` without a created worktree; `forgePanel/session-busy` while the
         * Session's Agent is not loaded or has other work; the working-directory service's error when the
         * source checkout no longer exists.
         */
        async continueInProject(session, signal) {
            signal.throwIfAborted();
            const created = this.createdWorktree(session);
            await this.maintain(session, async (agent, work) => {
                await this.home.workingDirectory.set(agent, created.repositoryRoot, AbortSignal.any([signal, work]));
            });
        }
        /* oxlint-enable typescript/require-await */
        /**
         * Hold the turn of a message entering a Session's next-turn queue while the
         * Session's requested worktree does not exist yet, or while the worktree
         * the Session works in is checked and, when gone, until it is restored or
         * left. The message is entering, so the delivery has not woken the Agent
         * yet and its wake waits for the hold. A message for the next step, such as
         * a notice another plugin queues, opens no turn and gets no hold.
         * @param agent - Agent whose inbox receives the message.
         * @param message - the entering message.
         */
        holdTurn(agent, message) {
            if (!agent.inbox.nextTurn.some(queued => queued.id === message.id))
                return;
            const session = agent.session;
            const state = this.worktreeState(session);
            if (state.request !== null && state.created === null && !state.locked) {
                this.creations.holdCreation(agent);
            }
            else if (state.created !== null && within(state.created.path, this.home.workingDirectory.get(session))) {
                this.creations.holdRestoration(agent, signal => this.missingFor(session, signal));
            }
        }
        /**
         * Check whether the worktree the Session works in is gone.
         * @param session - Session to check.
         * @param signal - cancellation of the check.
         * @returns the missing worktree, or null while it exists or once the Session works elsewhere.
         * @throws when the filesystem or Git cannot answer.
         */
        async missingFor(session, signal) {
            const directory = this.home.workingDirectory.get(session);
            const panel = this.panels.get(session);
            const missing = panel === undefined
                ? await missingWorktree(this.home, this.config, session, this.worktreeState(session), directory, signal)
                : await panel.checkMissing(signal);
            return this.home.workingDirectory.get(session) === directory ? missing : null;
        }
        /** The files of a change request at the head a status recorded, read once per head and base branch while the cache keeps them. */
        async headFiles(ref, snapshot, signal) {
            const { headSha, baseBranch } = snapshot;
            const key = changeRequestKey(ref);
            const version = JSON.stringify([headSha, baseBranch]);
            let read = this.patches.get(key, version);
            if (read === undefined) {
                read = await this.patchAt(ref, headSha, async (operation) => await this.home.forge.diff(ref, headSha, operation), signal);
                this.patches.set(key, version, read);
            }
            return this.layers.classify(parseDiff(read.patch), read.attributes);
        }
        /** The files of consecutive commits of a change request, from the first one's first parent, which is returned too, to the last. */
        async commitFiles(ref, commits, signal) {
            const list = await this.home.forge.commits(ref, signal);
            if (list === undefined)
                throw new RemoteError('forgePanel/diff-failed', 'The code host provider does not read commits', {});
            if ('code' in list)
                throw readError(list);
            const start = rangeStart(list.commits, commits);
            if (start === 'missing')
                throw new RemoteError('forgePanel/commits-missing', 'The chosen commits are no longer in the change request', {});
            if (start === 'not-linear')
                throw new RemoteError('forgePanel/commits-not-linear', 'The chosen commits are not one run of first parents', {});
            const parent = start.parent;
            if (parent === null)
                throw new RemoteError('forgePanel/diff-failed', 'The first chosen commit has no parent to compare with', {});
            const { patch, attributes } = await this.patchAt(ref, commits.to, async (operation) => await this.home.forge.compare(ref, parent, commits.to, operation), signal);
            return { files: this.layers.classify(parseDiff(patch), attributes), parent };
        }
        /**
         * Read a patch that ends at `commit` together with the root `.gitattributes` at that commit. A failed patch read
         * cancels the attributes read. Both reads end before the result: the patch's failure passes on first, and the
         * attributes failure only after the patch was read, so the outcome does not depend on which read ends first.
         * @param ref - change request whose repository holds the commit.
         * @param commit - commit the patch ends at.
         * @param readPatch - reads the patch under the given cancellation.
         * @param signal - request cancellation.
         * @returns the patch and the attributes text, empty when the commit has none.
         * @throws the Remote error for a refused patch or attributes read, or `signal.reason` when it aborts.
         */
        async patchAt(ref, commit, readPatch, signal) {
            const unneeded = new AbortController();
            const patch = readPatch(signal).then((result) => {
                if (typeof result !== 'string')
                    throw readError(result);
                return result;
            });
            const attributes = this.attributesAt(ref, commit, AbortSignal.any([signal, unneeded.signal]));
            void patch.then(undefined, () => { unneeded.abort(); });
            const [text, rules] = await Promise.allSettled([patch, attributes]);
            if (text.status === 'rejected')
                throw text.reason;
            if (rules.status === 'rejected')
                throw rules.reason;
            return { patch: text.value, attributes: rules.value };
        }
        /** The root `.gitattributes` of a change request's repository at a commit, empty when the commit has none. */
        async attributesAt(ref, commit, signal) {
            const attributes = await this.home.forge.fileText(ref, commit, ATTRIBUTES_PATH, signal);
            if (typeof attributes === 'string')
                return attributes;
            if (attributes.code === 'not-found')
                return '';
            throw readError(attributes);
        }
        /** Inspect the checkout of the Session's current directory, which local diffs read. */
        async checkoutOf(session, signal) {
            const inspection = await inspectCheckout(this.home, this.config, session, this.home.workingDirectory.get(session), signal);
            if (inspection === undefined)
                throw new RemoteError('forgePanel/not-a-checkout', 'The Session\'s directory is not inside a Git checkout', {});
            return inspection;
        }
        /** Read every check of a change request, refusing a list read at another head; `recheck` runs once the host answers. */
        async readChecks(ref, headSha, signal, recheck) {
            const result = await this.home.forge.fetchChecks(ref, signal);
            recheck();
            if ('code' in result)
                throw new RemoteError('forgePanel/checks-failed', result.message, {});
            if (result.headSha !== headSha)
                throw new RemoteError('forgePanel/stale-head', 'The change request head changed; refresh its status', {});
            return result;
        }
        /** Read the changes of a change request at the head of its latest status, or of chosen commits; `ahead` counts local commits. */
        async readDiff(target, commits, signal, ahead) {
            const { ref, update } = target;
            if (update === null || !('snapshot' in update)) {
                throw new RemoteError('forgePanel/diff-failed', 'The change request status has not been read yet', {});
            }
            if (commits !== null) {
                const { files } = await this.commitFiles(ref, commits, signal);
                const fileUrls = Object.fromEntries(files.map(file => [file.path, this.home.forge.fileUrl(ref, commits.to, file.path)]));
                return { headSha: commits.to, files, localAhead: null, fileUrls };
            }
            const { headSha, headBranch } = update.snapshot;
            const files = await this.headFiles(ref, update.snapshot, signal);
            const localAhead = await ahead(headBranch, headSha);
            signal.throwIfAborted();
            const fileUrls = Object.fromEntries(files.map(file => [file.path, this.home.forge.fileUrl(ref, headSha, file.path)]));
            return { headSha, files, localAhead, fileUrls };
        }
        /** Set or clear a viewed mark. */
        async writeViewed(ref, request, signal) {
            if (request.path === '')
                throw new Error('Invalid viewed file');
            const failure = await this.home.forge.setViewed(ref, request, signal);
            if (failure !== undefined)
                throw actionError(failure);
        }
        /** Read the review threads at the head of the latest status, reusing threads kept for that head and update time. */
        async readThreads(target, headSha, fresh, signal) {
            const { ref, update } = target;
            if (update === null || !('snapshot' in update)) {
                throw new RemoteError('forgePanel/review-failed', 'The change request status has not been read yet', {});
            }
            if (update.snapshot.headSha !== headSha) {
                throw new RemoteError('forgePanel/stale-head', `The change request head moved from ${headSha} to ${update.snapshot.headSha}`, {});
            }
            const key = changeRequestKey(ref);
            const version = JSON.stringify([headSha, update.snapshot.updatedAt]);
            const readAt = Date.now();
            const kept = fresh ? undefined : this.reviews.get(key, version, readAt);
            if (kept !== undefined)
                return kept;
            const token = this.reviews.token();
            const review = await this.home.forge.readReview(ref, headSha, signal);
            if ('code' in review)
                throw reviewError(review);
            this.reviews.set(key, version, review, readAt, token);
            return review;
        }
        /** Publish a comment or a completed review, then drop the threads kept for the change request. */
        async publishReview(ref, request, signal) {
            if (!isCommit(request.headSha))
                throw new Error('Invalid review commit');
            const comments = request.kind === 'comment' ? [request.comment] : request.comments;
            if (!comments.every(validComment))
                throw new Error('Invalid review comment');
            if (request.kind === 'review' && request.event !== 'approve' && request.body.trim() === '' && comments.length === 0)
                throw new Error('Empty review');
            try {
                return await this.home.forge.submitReview(ref, request, signal);
            }
            finally {
                this.reviews.drop(changeRequestKey(ref));
            }
        }
        /** Write to the review threads or the pending review, then drop the threads kept for the change request. */
        async writeThreads(ref, write, signal) {
            if (!isCommit(write.headSha))
                throw new Error('Invalid review commit');
            if (!validWrite(write))
                throw new Error('Invalid review write');
            try {
                return await this.home.forge.writeReview(ref, write, signal);
            }
            finally {
                this.reviews.drop(changeRequestKey(ref));
            }
        }
        /** The change request a review page URL names, with its latest polling result. */
        /** Request reviews of a change request from the given accounts, refusing an empty list or an empty login. */
        async askReviews(ref, reviewers, signal) {
            if (reviewers.length === 0 || reviewers.some(reviewer => reviewer.login.trim() === ''))
                throw new Error('Invalid reviewers');
            const failure = await this.home.forge.requestReviews(ref, { reviewers }, signal);
            if (failure !== undefined)
                throw actionError(failure);
        }
        /** List accounts a review of a change request can be requested from, failing with the host's reason. */
        async candidatesOf(ref, query, signal) {
            const result = await this.home.forge.reviewerCandidates(ref, query, signal);
            if ('code' in result)
                throw new RemoteError('forgePanel/reviewers-failed', result.message, {});
            return result;
        }
        served(url) {
            const ref = this.home.forge.changeRequestFromUrl(url);
            if (ref === undefined)
                throw new RemoteError('forgePanel/unrecognized-url', 'No provider serves this change request URL', {});
            return { ref, update: this.home.forge.latest(ref) ?? null };
        }
        /** Bind the change request a review conversation staged once the Session's message enters its inbox. */
        bindStaged(session) {
            const url = this.staged.get(session);
            if (url === undefined)
                return;
            this.staged.delete(session);
            // A provider withdrawn since the draft was staged leaves the message unbound.
            if (this.home.forge.changeRequestFromUrl(url) !== undefined)
                this.home.forgeSession.track(session, url);
        }
        /** A visible binding of the Session that a provider serves, which actions and reads are limited to. */
        bound(session, url) {
            const entry = this.home.forgeSession.changeRequests(session).find(candidate => candidate.url === url);
            if (entry?.ref == null)
                throw new RemoteError('forgePanel/not-bound', 'The change request is not bound to this Session or no provider serves it', {});
            return { ...entry, ref: entry.ref };
        }
        worktreeState(session) {
            return this.worktreeStates.stateOf(session);
        }
        /**
         * Refuse a new branch name that breaks a branch-name rule or names a local branch of the Session's checkout. The
         * rules cover every name `git check-ref-format` refuses, which the worktree service runs again at creation.
         */
        async checkBranchName(session, name, signal) {
            if (branchNameProblem(name) !== null)
                throw new RemoteError('forgePanel/invalid-name', 'The new branch name is invalid', {});
            const root = (await this.checkoutOf(session, signal)).checkout.root;
            if (await hasBranch(this.home, this.config, session, root, name, signal)) {
                throw new RemoteError('forgePanel/branch-exists', `A local branch named ${name} exists`, {});
            }
        }
        editableWorktree(session) {
            if (this.home.get('worktrees') === undefined) {
                throw new RemoteError('forgePanel/worktrees-unavailable', 'No worktree service is mounted', {});
            }
            return this.changeableWorktree(session);
        }
        /** The worktree state of a Session whose request may still change: no turn started, nothing created, and no attempt running. */
        changeableWorktree(session) {
            const state = this.worktreeState(session);
            if (state.locked || state.created !== null) {
                throw new RemoteError('forgePanel/session-started', 'The Session has started, so its worktree can no longer change', {});
            }
            // A creation records its worktree only for the request it started from.
            if (this.creations.of(session) !== null)
                throw new RemoteError('forgePanel/session-busy', 'The worktree is being created', {});
            return state;
        }
        createdWorktree(session) {
            const created = this.worktreeState(session).created;
            if (created === null)
                throw new RemoteError('forgePanel/no-worktree', 'The Session has no created worktree', {});
            return created;
        }
        /**
         * Run work as maintenance of the Session's Agent: inside the wait of a
         * message that waits for the removed worktree, else as a task of its own,
         * which the Agent refuses while it has other work.
         */
        async maintain(session, work) {
            const held = this.creations.within(session, work);
            if (held !== undefined) {
                await held;
                return;
            }
            const agent = this.home.agents.get(session.id);
            if (agent === undefined)
                throw new RemoteError('forgePanel/session-busy', 'The Session is not loaded', {});
            let running;
            try {
                running = agent.runMaintenance(async (signal) => { await work(agent, signal); });
            }
            catch (error) {
                throw new RemoteError('forgePanel/session-busy', 'The Session is busy', {}, { cause: error });
            }
            await running;
        }
        /** The shared change request states, created for the first stream from the Host's Session and storage services. */
        changeRequestStatesHub() {
            if (this.states !== undefined)
                return this.states;
            const ctx = this.home;
            const query = ctx.get('sessionQuery');
            const cache = ctx.get('sessionProjectionCache');
            const storage = ctx.get('storageDomain');
            const store = ctx.get('sessions');
            if (query === undefined || cache === undefined || storage === undefined || store === undefined) {
                throw new Error('forge-panel: change request states need the sessionQuery, sessionProjectionCache, storageDomain, and sessions services');
            }
            const visibleUrls = (session) => ctx.forgeSession.changeRequests(session).map(entry => entry.url);
            this.states = new ChangeRequestStates({
                sessions: async (signal) => (await query.listSessions(signal)).map(({ header }) => {
                    const live = store.get(header.id);
                    if (live !== undefined)
                        return { id: header.id, urls: visibleUrls(live) };
                    const bindings = cache.cachedSnapshot(header, ['forgeChangeRequests'])?.values.forgeChangeRequests;
                    return { id: header.id, urls: bindings?.filter(binding => !binding.dismissed).map(binding => binding.url) };
                }),
                onBindings: listener => ctx.sessionProjections.onChanged((session, key) => {
                    if (key === 'forgeChangeRequests')
                        listener(session.id, visibleUrls(session));
                }),
                refOf: url => ctx.forge.changeRequestFromUrl(url),
                watch: (ref, listener) => ctx.forge.watch(ref, listener),
                open: async () => {
                    const domain = await storage.open(changeRequestStatesDomain);
                    return { table: domain.table('states'), close: () => domain.close() };
                },
                report: (error) => { ctx.logger.warn(`forge-panel: storing a change request state failed: ${String(error)}`); },
            });
            return this.states;
        }
        /** Drop the threads kept for a change request after an accepted review change and let its panel entries report it. */
        reviewChanged(ref) {
            const key = changeRequestKey(ref);
            this.reviews.drop(key);
            this.reviewRevisions.set(key, (this.reviewRevisions.get(key) ?? 0) + 1);
            for (const panel of this.panels.values())
                panel.reviewChanged();
            for (const follower of this.reviewFollowers)
                if (follower.key === key)
                    follower.emit();
        }
        /** The files a lens request names with their reader and the key results for them are kept under. */
        async lensSubject(session, source, signal) {
            if (source.kind === 'local') {
                const inspection = await this.checkoutOf(session, signal);
                const root = inspection.checkout.root;
                const { scope } = source;
                const fork = scope.kind !== 'branch' ? null : await diffing(scope.base === null
                    ? forkPoint(gitIn(this.home, this.config, session, root, signal), inspection, this.worktreeState(session).created)
                    : chosenForkPoint(gitIn(this.home, this.config, session, root, signal), scope.base));
                const { files } = await diffing(localDiff(this.home, this.config, session, root, fork, scope, this.layers, signal));
                return {
                    key: JSON.stringify(['local', session.id, scope]),
                    source: { kind: 'local', scope },
                    files,
                    read: async (side, file, inner) => {
                        if (file.binary || (side === 'old' ? file.status === 'added' : file.status === 'deleted'))
                            return null;
                        return side === 'new'
                            ? await diffing(localText(this.home, this.config, session, root, scope, file.path, inner))
                            : await diffing(localOldText(this.home, this.config, session, root, scope, fork, file.previousPath ?? file.path, inner));
                    },
                };
            }
            const { ref, update } = this.bound(session, source.url);
            if (update === null || !('snapshot' in update)) {
                throw new RemoteError('forgePanel/lens-stale', 'The change request status has not been read yet', {});
            }
            const { snapshot } = update;
            const { commits } = source;
            let files;
            let newCommit;
            let oldCommit;
            if (commits === null) {
                files = await this.headFiles(ref, snapshot, signal);
                newCommit = snapshot.headSha;
                // One merge base serves every old side of the run; a failed lookup is tried again by the next read.
                let base;
                oldCommit = async (inner) => {
                    base ??= this.mergeBaseOf(ref, snapshot, inner);
                    try {
                        return await base;
                    }
                    catch (error) {
                        base = undefined;
                        throw error;
                    }
                };
            }
            else {
                const read = await this.commitFiles(ref, commits, signal);
                files = read.files;
                newCommit = commits.to;
                oldCommit = () => Promise.resolve(read.parent);
            }
            return {
                key: JSON.stringify(['change', changeRequestKey(ref), newCommit, commits]),
                source: { kind: 'change', ref, headSha: snapshot.headSha, commits },
                files,
                read: async (side, file, inner) => {
                    if (file.binary || (side === 'old' ? file.status === 'added' : file.status === 'deleted'))
                        return null;
                    const commit = side === 'new' ? newCommit : await oldCommit(inner);
                    const text = await this.home.forge.fileText(ref, commit, side === 'new' ? file.path : file.previousPath ?? file.path, inner);
                    if (typeof text === 'string')
                        return text;
                    if (text.code === 'not-found')
                        return null;
                    throw new Error(text.message);
                },
            };
        }
        /** The merge base whose files the old side of a change request's diff at the status's head shows. */
        async mergeBaseOf(ref, snapshot, signal) {
            if (snapshot.baseSha === undefined)
                throw new Error('The code host provider reports no base commit to read the old side at');
            const base = await this.home.forge.mergeBase(ref, snapshot.baseSha, snapshot.headSha, signal);
            if (typeof base !== 'string')
                throw new Error(base.message);
            return base;
        }
        panelOf(session) {
            let panel = this.panels.get(session);
            if (panel === undefined) {
                const revision = (ref) => this.reviewRevisions.get(changeRequestKey(ref)) ?? 0;
                const created = new SessionPanel(this.home, this.config, session, this.worktreeStates, this.creations, revision, () => {
                    if (this.panels.get(session) !== created)
                        return;
                    this.panels.delete(session);
                    void created.dispose();
                });
                panel = created;
                this.panels.set(session, panel);
            }
            return panel;
        }
    };
})();
export { ForgePanelController };
/**
 * Whether a value names a full commit object name.
 * @param value - the value from the browser.
 * @returns whether it is 40 or 64 hexadecimal digits.
 */
function isCommit(value) {
    return /^(?:[a-f0-9]{40}|[a-f0-9]{64})$/i.test(value);
}
/**
 * Whether a line comment from the browser names a path, consecutive positive lines, and text.
 * @param comment - the comment.
 * @returns whether a provider may write it.
 */
function validComment(comment) {
    return comment.path !== '' && comment.body.trim() !== '' && Number.isSafeInteger(comment.startLine) && comment.startLine >= 1
        && Number.isSafeInteger(comment.endLine) && comment.endLine >= comment.startLine;
}
/**
 * Whether a review write from the browser names its target and carries text where the write needs it.
 * @param write - the write.
 * @returns whether a provider may perform it.
 */
function validWrite(write) {
    switch (write.kind) {
        case 'reply': return write.thread !== '' && write.body.trim() !== '';
        case 'resolve': return write.thread !== '';
        case 'edit-comment': return write.comment !== '' && write.body.trim() !== '';
        case 'delete-comment': return write.comment !== '';
        case 'add-pending': return validComment(write.comment);
        case 'submit-pending': return write.review !== '' && (write.event !== 'request-changes' || write.body.trim() !== '');
        case 'discard-pending': return write.review !== '';
        /* v8 ignore next -- closed ForgeReviewWrite kind union exhaustiveness guard */
        default: return assertNever(write, 'ForgeReviewWrite.kind');
    }
}
/**
 * Report why the code host did not provide a diff or file.
 * @param failure - the provider's failure.
 * @returns `forgePanel/diff-too-large` for an answer over a size limit, `forgePanel/stale-head` for a head that moved,
 * else `forgePanel/diff-failed`, with the provider's message.
 */
function readError(failure) {
    switch (failure.code) {
        case 'too-large': return new RemoteError('forgePanel/diff-too-large', failure.message, {});
        case 'stale': return new RemoteError('forgePanel/stale-head', failure.message, {});
        case 'not-found':
        case 'unauthenticated':
        case 'rate-limited':
        case 'unsupported':
        case 'unavailable': return new RemoteError('forgePanel/diff-failed', failure.message, {});
        /* v8 ignore next -- closed ForgeFailure code union exhaustiveness guard */
        default: return assertNever(failure.code, 'ForgeFailure.code');
    }
}
/**
 * Report why the code host did not provide review threads.
 * @param failure - the provider's failure.
 * @returns `forgePanel/stale-head` for a head that moved, `forgePanel/review-unsupported` for a provider without
 * review reads, else `forgePanel/review-failed`, with the provider's message.
 */
function reviewError(failure) {
    switch (failure.code) {
        case 'stale': return new RemoteError('forgePanel/stale-head', failure.message, {});
        case 'unsupported': return new RemoteError('forgePanel/review-unsupported', failure.message, {});
        case 'not-found':
        case 'unauthenticated':
        case 'too-large':
        case 'rate-limited':
        case 'unavailable': return new RemoteError('forgePanel/review-failed', failure.message, {});
        /* v8 ignore next -- closed ForgeFailure code union exhaustiveness guard */
        default: return assertNever(failure.code, 'ForgeFailure.code');
    }
}
/**
 * Settle a diff read, reporting its size limit, its filter configuration, a missing fork point, a missing base branch, and chosen
 * commits that are not on the branch as Remote errors.
 * @param reading - the read.
 * @returns what the read returned.
 */
async function diffing(reading) {
    try {
        return await reading;
    }
    catch (error) {
        if (error instanceof FilterConfigError)
            throw new RemoteError('forgePanel/filter-config-failed', error.message, {}, { cause: error });
        if (error instanceof DiffTooLarge)
            throw new RemoteError('forgePanel/diff-too-large', error.message, {}, { cause: error });
        if (error instanceof NoForkPoint)
            throw new RemoteError('forgePanel/no-fork-point', error.message, {}, { cause: error });
        if (error instanceof BaseMissing)
            throw new RemoteError('forgePanel/base-missing', error.message, {}, { cause: error });
        if (error instanceof CommitsMissing)
            throw new RemoteError('forgePanel/commits-missing', error.message, {}, { cause: error });
        if (error instanceof CommitsNotLinear)
            throw new RemoteError('forgePanel/commits-not-linear', error.message, {}, { cause: error });
        throw error;
    }
}
/**
 * Report a failed change request action, separating a head that moved since the user confirmed it.
 * @param failure - the provider's failure.
 * @returns the Remote error to throw.
 */
function actionError(failure) {
    const code = failure.code === 'stale' ? 'forgePanel/stale-head' : failure.code === 'unknown' ? 'forgePanel/action-unknown'
        : 'forgePanel/action-failed';
    return new RemoteError(code, failure.message, {});
}
export default ForgePanelController;
//# sourceMappingURL=index.js.map