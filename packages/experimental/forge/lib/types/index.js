/** Registry of code-host providers with provider-neutral change requests and shared status polling. */
var __addDisposableResource = (this && this.__addDisposableResource) || function (env, value, async) {
    if (value !== null && value !== void 0) {
        if (typeof value !== "object" && typeof value !== "function") throw new TypeError("Object expected.");
        var dispose, inner;
        if (async) {
            if (!Symbol.asyncDispose) throw new TypeError("Symbol.asyncDispose is not defined.");
            dispose = value[Symbol.asyncDispose];
        }
        if (dispose === void 0) {
            if (!Symbol.dispose) throw new TypeError("Symbol.dispose is not defined.");
            dispose = value[Symbol.dispose];
            if (async) inner = dispose;
        }
        if (typeof dispose !== "function") throw new TypeError("Object not disposable.");
        if (inner) dispose = function() { try { inner.call(this); } catch (e) { return Promise.reject(e); } };
        env.stack.push({ value: value, dispose: dispose, async: async });
    }
    else if (async) {
        env.stack.push({ async: true });
    }
    return value;
};
var __disposeResources = (this && this.__disposeResources) || (function (SuppressedError) {
    return function (env) {
        function fail(e) {
            env.error = env.hasError ? new SuppressedError(e, env.error, "An error was suppressed during disposal.") : e;
            env.hasError = true;
        }
        var r, s = 0;
        function next() {
            while (r = env.stack.pop()) {
                try {
                    if (!r.async && s === 1) return s = 0, env.stack.push(r), Promise.resolve().then(next);
                    if (r.dispose) {
                        var result = r.dispose.call(r.value);
                        if (r.async) return s |= 2, Promise.resolve(result).then(next, function(e) { fail(e); return next(); });
                    }
                    else s |= 1;
                }
                catch (e) {
                    fail(e);
                }
            }
            if (s === 1) return env.hasError ? Promise.reject(env.error) : Promise.resolve();
            if (env.hasError) throw env.error;
        }
        return next();
    };
})(typeof SuppressedError === "function" ? SuppressedError : function (error, suppressed, message) {
    var e = new Error(message);
    return e.name = "SuppressedError", e.error = error, e.suppressed = suppressed, e;
});
import { Service } from '@deepseek-ai/cordis';
import z from '@deepseek-ai/schemastery';
import { deadline, MAX_TIMER_DELAY_MS } from '@deepseek-ai/dsh-timeout';
import { changeRequestKey } from "./keys.js";
import { nextPollDelay } from "./schedule.js";
export { changeRequestKey } from "./keys.js";
/**
 * Registry of forge providers. Watchers of one change request share a single
 * polling loop; each forge has at most one fetch in flight, which batches
 * every due change request of that forge.
 */
export class ForgeService extends Service {
    static Config = z.object({
        activeIntervalMs: z.number().default(30_000),
        idleIntervalMs: z.number().default(120_000),
        maxBackoffMs: z.number().default(600_000),
        fetchTimeoutMs: z.number().default(30_000),
    });
    config;
    providers = new Map();
    watches = new Map();
    fetching = new Set();
    pending = new Set();
    lifetime = new AbortController();
    timer;
    /**
     * Poll what is due. A field rather than a method, so the timer runs it on
     * the instance itself: a polling round started through a caller's `ctx.forge`
     * would otherwise run on that caller's shadow receiver, and every later round
     * would nest one more shadow until a property write overflows the stack.
     */
    tick = () => {
        this.timer = undefined;
        this.poll();
    };
    constructor(ctx, config) {
        super(ctx, 'forge');
        this.config = config;
        for (const key of ['activeIntervalMs', 'idleIntervalMs', 'maxBackoffMs', 'fetchTimeoutMs']) {
            const value = this.config[key];
            if (!Number.isSafeInteger(value) || value <= 0 || value > MAX_TIMER_DELAY_MS) {
                throw new Error(`forge: ${key} must be a positive integer no greater than ${MAX_TIMER_DELAY_MS}`);
            }
        }
        if (this.config.maxBackoffMs < this.config.activeIntervalMs) {
            throw new Error('forge: maxBackoffMs must be greater than or equal to activeIntervalMs');
        }
        ctx.effect(() => async () => {
            this.lifetime.abort(new Error('forge service disposed'));
            clearTimeout(this.timer);
            this.timer = undefined;
            await Promise.allSettled(this.pending);
        }, 'forge: stop polling');
    }
    /**
     * Register the provider of one forge family as an effect on the calling
     * fiber. Watches of that forge receive an `unavailable` failure when the
     * registration ends. Unregistering cancels and awaits its in-flight calls;
     * results from the withdrawn registration are discarded.
     * @param provider - provider to serve `provider.forge` on `provider.hosts`.
     * @returns the disposer that unregisters the provider and waits for its calls to finish.
     * @throws when another provider already serves the same forge or one of the same hosts, compared without case.
     */
    register(provider) {
        const dispose = this.ctx.effect(() => {
            if (this.providers.has(provider.forge))
                throw new Error(`forge: a provider for "${provider.forge}" is already registered`);
            for (const { provider: other } of this.providers.values()) {
                const taken = new Set(other.hosts.map(host => host.toLowerCase()));
                const host = provider.hosts.find(candidate => taken.has(candidate.toLowerCase()));
                if (host !== undefined)
                    throw new Error(`forge: host "${host}" is already served by the "${other.forge}" provider`);
            }
            const registration = { provider, lifetime: new AbortController(), pending: new Set() };
            this.providers.set(provider.forge, registration);
            for (const watch of this.watches.values()) {
                if (watch.ref.repository.forge === provider.forge)
                    watch.dueAt = Date.now();
            }
            this.providersChanged(provider.forge);
            this.schedule();
            return async () => {
                this.providers.delete(provider.forge);
                registration.lifetime.abort(new Error(`forge: provider "${provider.forge}" was unregistered`));
                for (const watch of [...this.watches.values()]) {
                    if (watch.ref.repository.forge === provider.forge)
                        this.settle(watch, this.missing(provider.forge), undefined);
                }
                this.providersChanged(provider.forge);
                this.schedule();
                await Promise.allSettled(registration.pending);
            };
        }, `forge.register(${provider.forge})`);
        return async () => { await dispose(); };
    }
    /**
     * Name a forge family and its change requests for readers.
     * @param forge - forge family name, such as `github`.
     * @returns the registered provider's description, or undefined when no provider serves the family.
     */
    describe(forge) {
        const provider = this.providers.get(forge)?.provider;
        return provider === undefined ? undefined : { forge, label: provider.label, changeRequestNoun: provider.changeRequestNoun };
    }
    /**
     * Map a Git remote URL to a repository through the provider that serves its host.
     * @param url - fetch or push URL as Git reports it.
     * @returns the repository, or undefined when no provider serves the URL.
     */
    repositoryFromRemote(url) {
        for (const { provider } of this.providers.values()) {
            const repository = provider.repositoryFromRemote(url);
            if (repository !== undefined)
                return repository;
        }
        return undefined;
    }
    /**
     * Map a change request web URL through the provider that serves its host.
     * @param url - web URL of a pull or merge request.
     * @returns the change request, or undefined when no provider serves the URL.
     */
    changeRequestFromUrl(url) {
        for (const { provider } of this.providers.values()) {
            const ref = provider.changeRequestFromUrl(url);
            if (ref !== undefined)
                return ref;
        }
        return undefined;
    }
    /**
     * Build the canonical web URL of a change request.
     * @param ref - change request served by a registered provider.
     * @returns the provider's canonical URL.
     * @throws when no provider serves the change request's forge.
     */
    changeRequestUrl(ref) {
        return this.provider(ref.repository.forge).changeRequestUrl(ref);
    }
    /**
     * Find open change requests whose head is `branch`, excluding the default branch and forks.
     * @param repository - repository served by a registered provider.
     * @param branch - head branch name on the host.
     * @param signal - cancellation for the lookup.
     * @returns matching change requests, newest first as the provider reports them.
     * @throws when no provider serves the repository's forge or the lookup fails.
     */
    async findByHead(repository, branch, signal) {
        return await this.invoke(this.registration(repository.forge), signal, (provider, operation) => provider.findByHead(repository, branch, operation));
    }
    /**
     * Report whether the provider can reach the repository's host with current credentials.
     * @param repository - repository served by a registered provider.
     * @param signal - cancellation for the probe.
     * @returns the provider's readiness for the host.
     * @throws when no provider serves the repository's forge.
     */
    async readiness(repository, signal) {
        return await this.invoke(this.registration(repository.forge), signal, (provider, operation) => provider.readiness(repository.host, operation));
    }
    /**
     * Mark a draft change request ready for review, then poll it at once when it is watched.
     * @param ref - change request served by a registered provider.
     * @param signal - cancellation of the request.
     * @returns undefined once the host accepted the change, or why it did not.
     * @throws when no provider serves the change request's forge, or with `signal.reason` when it aborts.
     */
    async markReady(ref, signal) {
        const failure = await this.invoke(this.registration(ref.repository.forge), signal, (provider, operation) => provider.markReady(ref, operation));
        this.refresh(ref);
        return failure;
    }
    /**
     * Merge a change request while its head is still `request.headSha`, then
     * poll it at once when it is watched.
     * @param ref - change request served by a registered provider.
     * @param request - merge method and the head commit the user confirmed.
     * @param signal - cancellation of the request.
     * @returns undefined once the host merged it, or why it did not.
     * @throws when no provider serves the change request's forge, or with `signal.reason` when it aborts.
     */
    async merge(ref, request, signal) {
        const failure = await this.invoke(this.registration(ref.repository.forge), signal, (provider, operation) => provider.merge(ref, request, operation));
        this.refresh(ref);
        return failure;
    }
    /**
     * Rerun the failed checks of a change request's head commit while the head is still `request.headSha`, then poll it
     * at once when it is watched.
     * @param ref - change request served by a registered provider.
     * @param request - the head commit whose checks the user saw.
     * @param signal - cancellation of the request.
     * @returns undefined once the host accepted the rerun, or why it did not; a provider that reruns no checks fails.
     * @throws when no provider serves the change request's forge, or with `signal.reason` when it aborts.
     */
    async rerunChecks(ref, request, signal) {
        return await this.act(ref, signal, provider => provider.rerunChecks?.bind(provider), 'reruns no checks', (action, operation) => action(ref, request, operation));
    }
    /**
     * Request reviews of a change request from more reviewers, then poll it at once when it is watched.
     * @param ref - change request served by a registered provider.
     * @param request - the reviewers to ask.
     * @param signal - cancellation of the request.
     * @returns undefined once the host accepted the request, or why it did not; a provider that requests no reviews fails.
     * @throws when no provider serves the change request's forge, or with `signal.reason` when it aborts.
     */
    async requestReviews(ref, request, signal) {
        return await this.act(ref, signal, provider => provider.reviewerCandidates === undefined ? undefined : provider.requestReviews?.bind(provider), 'requests no reviews', (action, operation) => action(ref, request, operation));
    }
    /**
     * List accounts a review of a change request can be requested from.
     * @param ref - change request served by a registered provider.
     * @param query - text the login or name contains; empty for the host's suggestions and first accounts.
     * @param signal - cancellation of the read.
     * @returns the accounts, the host's suggestions first, or why the host did not list them; a provider that requests no
     * reviews returns `unsupported`.
     * @throws when no provider serves the change request's forge, or with `signal.reason` when it aborts.
     */
    async reviewerCandidates(ref, query, signal) {
        return await this.invoke(this.registration(ref.repository.forge), signal, (provider, operation) => provider.reviewerCandidates === undefined || provider.requestReviews === undefined
            ? Promise.resolve({ code: 'unsupported', message: 'This provider requests no reviews' })
            : provider.reviewerCandidates(ref, query, operation));
    }
    /**
     * Bring the base branch's new commits into a change request's head branch while its head is still
     * `request.headSha`, then poll it at once when it is watched.
     * @param ref - change request served by a registered provider.
     * @param request - update method and the head commit the user confirmed.
     * @param signal - cancellation of the request.
     * @returns undefined once the host accepted the update, or why it did not; a provider that updates no branches fails.
     * @throws when no provider serves the change request's forge, or with `signal.reason` when it aborts.
     */
    async updateBranch(ref, request, signal) {
        return await this.act(ref, signal, provider => provider.updateBranch?.bind(provider), 'updates no branches', (action, operation) => action(ref, request, operation));
    }
    /**
     * Read complete check details independently of periodic polling.
     * @param ref - change request served by a registered provider.
     * @param signal - cancellation of the detail view.
     * @returns a complete snapshot or the provider's failure; unsupported providers return unavailable.
     * @throws on cancellation, provider disposal, or expiry of this read's own `fetchTimeoutMs` deadline.
     */
    async fetchChecks(ref, signal) {
        const env_1 = { stack: [], error: void 0, hasError: false };
        try {
            const timeout = __addDisposableResource(env_1, deadline(signal, this.config.fetchTimeoutMs, 'FORGE_FETCH_TIMEOUT'), false);
            return await this.invoke(this.registration(ref.repository.forge), timeout.signal, (provider, operation) => provider.fetchChecks?.(ref, operation)
                ?? Promise.resolve({ code: 'unavailable', message: 'This provider does not support complete check reads' }));
        }
        catch (e_1) {
            env_1.error = e_1;
            env_1.hasError = true;
        }
        finally {
            __disposeResources(env_1);
        }
    }
    /**
     * Read the changes of a change request at one head commit as its host
     * computes them. The first `stale` failure at a head commit polls a watched
     * change request again at once, so its next status names the current head;
     * later stale reads at the same commit wait for the regular poll, which
     * bounds the reads while the host's answers disagree. When the latest status of a watched change request names
     * `headSha`, its `baseSha` goes to the provider, which may then read the patch while it confirms the head.
     * @param ref - change request served by a registered provider.
     * @param headSha - head commit the patch must describe, usually the head of the latest status.
     * @param signal - cancellation of the read.
     * @returns one unified patch with `a/` and `b/` path prefixes, or why the host did not provide it at `headSha`.
     * @throws when no provider serves the change request's forge, or with `signal.reason` when it aborts.
     */
    async diff(ref, headSha, signal) {
        const latest = this.watches.get(changeRequestKey(ref))?.latest;
        const base = latest !== undefined && 'snapshot' in latest && latest.snapshot.headSha === headSha ? latest.snapshot.baseSha : undefined;
        const result = await this.invoke(this.registration(ref.repository.forge), signal, (provider, operation) => provider.diff(ref, headSha, operation, base));
        if (typeof result !== 'string')
            this.staleRead(ref, headSha, result.code);
        return result;
    }
    /**
     * Read the review threads of a change request at one head commit. A
     * `stale` failure polls a watched change request again as {@link ForgeService.diff} does.
     * @param ref - change request served by a registered provider.
     * @param headSha - head commit the threads must be read at, usually the head of the displayed diff.
     * @param signal - cancellation of the read.
     * @returns the threads read at `headSha`, or why the host did not provide them; `unsupported` when the provider cannot read reviews.
     * @throws when no provider serves the change request's forge, or with `signal.reason` when it aborts.
     */
    async readReview(ref, headSha, signal) {
        const result = await this.invoke(this.registration(ref.repository.forge), signal, (provider, operation) => provider.readReview?.(ref, headSha, operation)
            ?? Promise.resolve({ code: 'unsupported', message: 'This provider does not support review reads' }));
        if ('code' in result)
            this.staleRead(ref, headSha, result.code);
        return result;
    }
    /**
     * Write to the review threads or the pending review of a change request while its head is still `write.headSha`, then
     * poll the change request at once when it is watched, unless the provider cannot write reviews. A `stale` result polls
     * it as a stale read does; a write the host took is announced with `forge/review-changed`.
     * @param ref - change request served by a registered provider.
     * @param write - the write and the head commit the user saw.
     * @param signal - cancellation of the write.
     * @returns whether the host took the write; `unsupported` when the provider cannot write reviews, and `unknown` when the
     * outcome must be checked on the host before the write is tried again.
     * @throws when no provider serves the change request's forge, or with `signal.reason` when it aborts.
     */
    async writeReview(ref, write, signal) {
        const result = await this.invoke(this.registration(ref.repository.forge), signal, (provider, operation) => provider.writeReview?.(ref, write, operation)
            ?? Promise.resolve({ ok: false, code: 'unsupported', message: 'This provider does not support review writes' }));
        if (!result.ok && result.code === 'stale')
            this.staleRead(ref, write.headSha, result.code);
        else if (result.ok || result.code !== 'unsupported')
            this.refresh(ref);
        if (result.ok)
            this.reviewChanged(ref, { kind: 'write', write: write.kind, headSha: write.headSha });
        return result;
    }
    /**
     * Read the signed-in user's viewed marks on the files of a change request at one head commit. A `stale` failure
     * polls a watched change request again as {@link ForgeService.diff} does.
     * @param ref - change request served by a registered provider.
     * @param headSha - head commit the marks must be read at, usually the head of the displayed diff.
     * @param signal - cancellation of the read.
     * @returns the marks read at `headSha`, why the host did not provide them, or undefined when the provider keeps no
     * viewed marks.
     * @throws when no provider serves the change request's forge, or with `signal.reason` when it aborts.
     */
    async viewedFiles(ref, headSha, signal) {
        const result = await this.invoke(this.registration(ref.repository.forge), signal, (provider, operation) => provider.viewedFiles === undefined || provider.setViewed === undefined
            ? Promise.resolve(undefined) : provider.viewedFiles(ref, headSha, operation));
        if (result !== undefined && 'code' in result)
            this.staleRead(ref, headSha, result.code);
        return result;
    }
    /**
     * Set or clear the signed-in user's viewed mark on one file of a change request while its head is still
     * `request.headSha`. A `stale` failure polls a watched change request again as {@link ForgeService.diff} does; a saved
     * mark is announced with `forge/review-changed`.
     * @param ref - change request served by a registered provider.
     * @param request - the file, its mark, and the head commit the user saw.
     * @param signal - cancellation of the request.
     * @returns undefined once the host saved the mark, or why it did not; a provider that keeps no viewed marks fails.
     * @throws when no provider serves the change request's forge, or with `signal.reason` when it aborts.
     */
    async setViewed(ref, request, signal) {
        const failure = await this.invoke(this.registration(ref.repository.forge), signal, (provider, operation) => provider.viewedFiles === undefined || provider.setViewed === undefined
            ? Promise.resolve({ code: 'failed', message: 'This provider keeps no viewed marks' })
            : provider.setViewed(ref, request, operation));
        if (failure?.code === 'stale')
            this.staleRead(ref, request.headSha, failure.code);
        if (failure === undefined)
            this.reviewChanged(ref, { kind: 'viewed', path: request.path, viewed: request.viewed, headSha: request.headSha });
        return failure;
    }
    /**
     * List the commits of a change request at its current head.
     * @param ref - change request served by a registered provider.
     * @param signal - cancellation of the read.
     * @returns the commits, why the host did not provide them, or undefined when the provider does not read commits.
     * @throws when no provider serves the change request's forge, or with `signal.reason` when it aborts.
     */
    async commits(ref, signal) {
        return await this.invoke(this.registration(ref.repository.forge), signal, (provider, operation) => provider.commits === undefined || provider.compare === undefined
            ? Promise.resolve(undefined) : provider.commits(ref, operation));
    }
    /**
     * Read the changes between two commits of a change request's repository.
     * @param ref - change request served by a registered provider.
     * @param base - full object name of the commit compared from.
     * @param head - full object name of a commit that descends from `base`.
     * @param signal - cancellation of the read.
     * @returns one unified patch with `a/` and `b/` path prefixes, or why the host did not provide it; a provider that
     * does not read commits returns `unavailable`.
     * @throws when no provider serves the change request's forge, or with `signal.reason` when it aborts.
     */
    async compare(ref, base, head, signal) {
        return await this.invoke(this.registration(ref.repository.forge), signal, (provider, operation) => provider.commits === undefined || provider.compare === undefined
            ? Promise.resolve({ code: 'unavailable', message: 'This provider does not read commits' })
            : provider.compare(ref, base, head, operation));
    }
    /**
     * Find the merge base of two commits of a change request's repository: the commit whose files the old side of the
     * change request's diff shows when `base` is the snapshot's `baseSha` and `head` its `headSha`.
     * @param ref - change request served by a registered provider.
     * @param base - full object name of the base commit.
     * @param head - full object name of the head commit.
     * @param signal - cancellation of the read.
     * @returns the merge base's full object name, or why the host did not provide it; `unsupported` when the provider
     * cannot name merge bases.
     * @throws when no provider serves the change request's forge, or with `signal.reason` when it aborts.
     */
    async mergeBase(ref, base, head, signal) {
        return await this.invoke(this.registration(ref.repository.forge), signal, (provider, operation) => provider.mergeBase?.(ref, base, head, operation)
            ?? Promise.resolve({ code: 'unsupported', message: 'This provider does not name merge bases' }));
    }
    /**
     * List the viewer lists every registered provider offers; `forge/providers-changed` announces a change.
     * @returns one source per provider that declares viewer lists and reads them, in registration order.
     */
    viewerSources() {
        const sources = [];
        for (const { provider } of this.providers.values()) {
            const { viewer } = provider;
            if (viewer !== undefined && provider.listForViewer !== undefined && provider.countForViewer !== undefined) {
                sources.push({ forge: provider.forge, hosts: viewer.hosts, filters: viewer.filters, maxItems: viewer.maxItems });
            }
        }
        return sources;
    }
    /**
     * Read one list of open change requests that involve the signed-in user.
     * @param forge - forge family of a registered provider.
     * @param query - host, list, repository, and limit of the read.
     * @param signal - cancellation of the read.
     * @returns the list, or why the host did not provide it; `unsupported` when the provider does not offer the host or list.
     * @throws when no provider serves `forge`, or with `signal.reason` when it aborts.
     */
    async listForViewer(forge, query, signal) {
        return await this.invoke(this.registration(forge), signal, (provider, operation) => {
            const reads = viewerReads(provider, query.host, query.filter);
            return 'code' in reads ? Promise.resolve(reads) : reads.list(query, operation);
        });
    }
    /**
     * Count the change requests in each viewer list a provider offers on one host.
     * @param forge - forge family of a registered provider.
     * @param host - lowercase host name the provider lists on.
     * @param signal - cancellation of the read.
     * @returns the count of each list, or why the host did not provide them; `unsupported` when the provider does not list on `host`.
     * @throws when no provider serves `forge`, or with `signal.reason` when it aborts.
     */
    async countForViewer(forge, host, signal) {
        return await this.invoke(this.registration(forge), signal, (provider, operation) => {
            const reads = viewerReads(provider, host, undefined);
            return 'code' in reads ? Promise.resolve(reads) : reads.count(host, operation);
        });
    }
    /**
     * Read the description and labels of a change request.
     * @param ref - change request served by a registered provider.
     * @param signal - cancellation of the read.
     * @returns the description, or why the host did not provide it; `unsupported` when the provider reads no descriptions.
     * @throws when no provider serves the change request's forge, or with `signal.reason` when it aborts.
     */
    async readDescription(ref, signal) {
        return await this.invoke(this.registration(ref.repository.forge), signal, (provider, operation) => provider.readDescription?.(ref, operation)
            ?? Promise.resolve({ code: 'unsupported', message: 'This provider does not read descriptions' }));
    }
    /**
     * Publish one comment or a completed review, then refresh the watched status; a publication the host took is announced
     * with `forge/review-changed`.
     * @param ref - change request served by a registered provider.
     * @param request - explicitly selected commit, comments, and review decision.
     * @param signal - request cancellation.
     * @returns a publication URL or a failure, including an unknown write outcome.
     */
    async submitReview(ref, request, signal) {
        const result = await this.invoke(this.registration(ref.repository.forge), signal, (provider, operation) => provider.submitReview?.(ref, request, operation)
            ?? Promise.resolve({ ok: false, code: 'unsupported', message: 'This provider does not support review submission' }));
        this.refresh(ref);
        if (result.ok)
            this.reviewChanged(ref, { kind: 'submit', headSha: request.headSha });
        return result;
    }
    /**
     * Read the text of one file at a commit of a change request's repository.
     * @param ref - change request served by a registered provider.
     * @param commit - commit object name.
     * @param path - path relative to the repository root.
     * @param signal - cancellation of the read.
     * @returns the text, or why the host did not provide it.
     * @throws when no provider serves the change request's forge, or with `signal.reason` when it aborts.
     */
    async fileText(ref, commit, path, signal) {
        return await this.invoke(this.registration(ref.repository.forge), signal, (provider, operation) => provider.fileText(ref, commit, path, operation));
    }
    /**
     * Build the web page of one file at a commit of a change request's repository.
     * @param ref - change request served by a registered provider.
     * @param commit - commit object name.
     * @param path - path relative to the repository root.
     * @returns the provider's URL.
     * @throws when no provider serves the change request's forge.
     */
    fileUrl(ref, commit, path) {
        return this.provider(ref.repository.forge).fileUrl(ref, commit, path);
    }
    /**
     * Watch one change request as an effect on the calling fiber. The first
     * watcher starts polling at once; listeners receive every later result,
     * and `latest` returns the current one. Polling stops when the last watcher
     * leaves. Listeners must not throw; a thrown error is logged and skipped.
     * @param ref - change request to poll.
     * @param listener - receives each polling result.
     * @returns the disposer that stops this watch.
     */
    watch(ref, listener) {
        const key = changeRequestKey(ref);
        const dispose = this.ctx.effect(() => {
            let watch = this.watches.get(key);
            if (watch === undefined) {
                watch = { key, ref, listeners: new Set(), latest: undefined, dueAt: Date.now(), failures: 0, staleHead: undefined };
                this.watches.set(key, watch);
                this.schedule();
            }
            const owned = watch;
            owned.listeners.add(listener);
            return () => {
                owned.listeners.delete(listener);
                if (owned.listeners.size === 0 && this.watches.get(key) === owned) {
                    this.watches.delete(key);
                    this.schedule();
                }
            };
        }, 'forge.watch()');
        return () => void dispose();
    }
    /**
     * Poll a watched change request at once, including after a terminal state.
     * A fetch already in flight is followed immediately by another fetch; an
     * unwatched change request is unchanged.
     * @param ref - change request to poll.
     */
    refresh(ref) {
        const watch = this.watches.get(changeRequestKey(ref));
        if (watch === undefined)
            return;
        watch.dueAt = Date.now();
        this.schedule();
    }
    /**
     * Read the latest polling result of a watched change request.
     * @param ref - change request to read.
     * @returns the latest result, or undefined before the first result or without a watch.
     */
    latest(ref) {
        return this.watches.get(changeRequestKey(ref))?.latest;
    }
    /** Poll a watched change request at once after the first `stale` read or write at `headSha`; later ones wait for the regular poll. */
    staleRead(ref, headSha, code) {
        const watch = this.watches.get(changeRequestKey(ref));
        if (code !== 'stale' || watch === undefined || watch.staleHead === headSha)
            return;
        watch.staleHead = headSha;
        this.refresh(ref);
    }
    /**
     * Run one optional provider action, then poll the change request at once when it is watched and the provider has the
     * action.
     * @param ref - change request served by a registered provider.
     * @param signal - cancellation of the action.
     * @param pick - the provider's action, or undefined when it lacks the capability.
     * @param missing - what a provider without the action does not do, for its failure.
     * @param run - calls the action.
     * @returns the action's failure, or undefined once the host accepted it.
     */
    async act(ref, signal, pick, missing, run) {
        // Null stands for a provider without the action, which the host was never asked about.
        const failure = await this.invoke(this.registration(ref.repository.forge), signal, (provider, operation) => {
            const action = pick(provider);
            return action === undefined ? Promise.resolve(null) : run(action, operation);
        });
        if (failure === null)
            return { code: 'failed', message: `This provider ${missing}` };
        this.refresh(ref);
        return failure;
    }
    provider(forge) {
        return this.registration(forge).provider;
    }
    providersChanged(forge) {
        this.announce('provider change', () => this.ctx.parallel('forge/providers-changed', forge));
    }
    reviewChanged(ref, change) {
        this.announce('review change', () => this.ctx.parallel('forge/review-changed', ref, change));
    }
    /**
     * Start one parallel dispatch unless the service stopped, keeping it among the work disposal waits for and logging
     * listener failures.
     */
    announce(what, dispatch) {
        if (this.lifetime.signal.aborted)
            return;
        const task = dispatch().catch((error) => {
            this.ctx.logger.warn(`forge: ${what} listener failed: ${String(error)}`);
        });
        this.pending.add(task);
        void task.then(() => this.pending.delete(task));
    }
    registration(forge) {
        const registration = this.providers.get(forge);
        if (registration === undefined)
            throw new Error(`forge: ${this.missing(forge).message}`);
        return registration;
    }
    async invoke(registration, signal, action) {
        const operation = AbortSignal.any([signal, this.lifetime.signal, registration.lifetime.signal]);
        operation.throwIfAborted();
        const completion = Promise.withResolvers();
        registration.pending.add(completion.promise);
        this.pending.add(completion.promise);
        try {
            const result = await action(registration.provider, operation);
            operation.throwIfAborted();
            return result;
        }
        finally {
            registration.pending.delete(completion.promise);
            this.pending.delete(completion.promise);
            completion.resolve();
        }
    }
    missing(forge) {
        return { code: 'unavailable', message: `no provider is registered for "${forge}"` };
    }
    schedule() {
        clearTimeout(this.timer);
        this.timer = undefined;
        if (this.lifetime.signal.aborted)
            return;
        let next;
        for (const watch of this.watches.values()) {
            if (watch.dueAt === undefined || this.fetching.has(watch.ref.repository.forge))
                continue;
            next = next === undefined ? watch.dueAt : Math.min(next, watch.dueAt);
        }
        if (next === undefined)
            return;
        this.timer = setTimeout(this.tick, Math.max(0, next - Date.now()));
    }
    poll() {
        const now = Date.now();
        const due = new Map();
        for (const watch of this.watches.values()) {
            const forge = watch.ref.repository.forge;
            if (watch.dueAt === undefined || watch.dueAt > now || this.fetching.has(forge))
                continue;
            const batch = due.get(forge);
            if (batch === undefined)
                due.set(forge, [watch]);
            else
                batch.push(watch);
        }
        for (const [forge, batch] of due) {
            const task = this.fetch(forge, batch);
            this.pending.add(task);
            void task.then(() => this.pending.delete(task));
        }
        this.schedule();
    }
    /** Fetch one forge's batch; never rejects. */
    async fetch(forge, batch) {
        this.fetching.add(forge);
        for (const watch of batch)
            watch.dueAt = undefined;
        let results;
        let failure;
        const registration = this.providers.get(forge);
        try {
            if (registration === undefined) {
                failure = this.missing(forge);
            }
            else {
                const env_2 = { stack: [], error: void 0, hasError: false };
                try {
                    const timeout = __addDisposableResource(env_2, deadline(this.lifetime.signal, this.config.fetchTimeoutMs, 'FORGE_FETCH_TIMEOUT'), false);
                    results = await this.invoke(registration, timeout.signal, (provider, operation) => provider.fetch(batch.map(watch => watch.ref), operation));
                }
                catch (e_2) {
                    env_2.error = e_2;
                    env_2.hasError = true;
                }
                finally {
                    __disposeResources(env_2);
                }
            }
        }
        catch (error) {
            failure = { code: 'unavailable', message: error instanceof Error ? error.message : String(error) };
        }
        finally {
            this.fetching.delete(forge);
        }
        if (this.lifetime.signal.aborted)
            return;
        if (registration !== this.providers.get(forge)) {
            this.schedule();
            return;
        }
        for (const watch of batch) {
            if (this.watches.get(watch.key) !== watch)
                continue;
            const result = failure ?? results?.get(watch.key) ?? { code: 'unavailable', message: `provider returned no result for ${watch.key}` };
            this.settle(watch, result, watch.dueAt);
        }
        this.schedule();
    }
    settle(watch, result, refreshAt) {
        const fetchedAt = Date.now();
        let update;
        if ('code' in result) {
            watch.failures++;
            update = { key: watch.key, fetchedAt, failure: result };
        }
        else {
            watch.failures = 0;
            update = { key: watch.key, fetchedAt, snapshot: result };
        }
        watch.latest = update;
        const delay = nextPollDelay(result, watch.failures, this.config);
        // A refresh requested after this fetch started needs a subsequent fetch, even for a terminal result.
        watch.dueAt = refreshAt ?? (delay === undefined ? undefined : fetchedAt + delay);
        for (const listener of [...watch.listeners]) {
            try {
                listener(update);
            }
            catch (error) {
                this.ctx.logger.warn(`forge: change request listener failed: ${String(error)}`);
            }
        }
    }
}
const UNSUPPORTED_VIEWER = { code: 'unsupported', message: 'This provider does not read viewer lists' };
/**
 * The viewer reads a provider offers on a host.
 * @param provider - registered provider.
 * @param host - host the read names.
 * @param filter - list the read names, or undefined for the counts of every list.
 * @returns the bound reads, or an `unsupported` failure naming the missing host or list.
 */
function viewerReads(provider, host, filter) {
    const { viewer } = provider;
    const list = provider.listForViewer?.bind(provider);
    const count = provider.countForViewer?.bind(provider);
    if (viewer === undefined || list === undefined || count === undefined)
        return UNSUPPORTED_VIEWER;
    if (!viewer.hosts.includes(host))
        return { code: 'unsupported', message: `This provider does not list change requests on ${host}` };
    if (filter !== undefined && !viewer.filters.has(filter))
        return { code: 'unsupported', message: `This provider does not read the ${filter} list` };
    return { list, count };
}
export default ForgeService;
//# sourceMappingURL=index.js.map