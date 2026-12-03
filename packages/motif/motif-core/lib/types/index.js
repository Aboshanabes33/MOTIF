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
import { MediaHttpCarrier } from "./media-http.js";
import { managedMediaRunner } from "./media-process.js";
/**
 * Motif host services: Brand folders and the native AI-account connection the
 * shell drives. One Remote namespace (`motif`) keeps the browser surface free
 * of filesystem and process access.
 *
 * @module @deepseek-ai/dsh-motif-core
 */
import { realpathSync } from 'node:fs';
import { createHostMonitoring } from "./sentry.js";
import { createHostAnalytics } from "./posthog.js";
import { resolve } from 'node:path';
import z from '@deepseek-ai/schemastery';
import { dshPath } from '@deepseek-ai/dsh-home-paths';
import { Remote, TypertRemoteService } from '@deepseek-ai/dsh-typert-protocol';
import { reduceActivity } from "./activity.js";
import { createBrandWithWorkspace } from "./create-brand-workspace.js";
import { parseCredentialKey } from '@deepseek-ai/dsh-credentials';
import { listBrandsDetailed, listTimeline } from "./brand-store.js";
import { analyzeWebsite } from "./website-analysis.js";
import { apiKeyStatus, deleteApiKey, MOTIF_API_PROVIDERS, saveApiKey, storedApiKey, testApiKey, validateApiKey, } from "./credentials.js";
import { DEFAULT_COMMANDS, inspectConnections, installBackend, signInBackend, testBackend, } from "./connection.js";
export { createBrand, listBrands, listBrandsDetailed, listTimeline, brandMarkdown, normalizeIdentity, slugify, MotifBrandError, MotifBrandCorruptError, removeCreatedBrand } from "./brand-store.js";
export { createBrandWithWorkspace } from "./create-brand-workspace.js";
export { analyzeWebsite, parseWebsiteUrl } from "./website-analysis.js";
export { reduceActivity } from "./activity.js";
export { DEFAULT_COMMANDS, inspectConnections, installBackend, platformExecutable, signInBackend, testBackend, } from "./connection.js";
export { API_PROVIDERS, MOTIF_API_PROVIDERS, apiKeyStatus, credentialRecordKey, deleteApiKey, maskApiKey, saveApiKey, storedApiKey, testApiKey, validateApiKey, } from "./credentials.js";
/** Schema declaration of every accepted setting. */
export const Config = z.object({
    root: z.string().min(1),
    claudeCommand: z.string().min(1),
    codexCommand: z.string().min(1),
});
/** Host owner of the `motif` Remote namespace. */
let MotifController = (() => {
    let _classSuper = TypertRemoteService;
    let _instanceExtraInitializers = [];
    let _snapshot_decorators;
    let _createBrand_decorators;
    let _analyzeWebsite_decorators;
    let _timeline_decorators;
    let _installBackend_decorators;
    let _signIn_decorators;
    let _test_decorators;
    let _saveApiKey_decorators;
    let _testApiKey_decorators;
    let _deleteApiKey_decorators;
    let _apiKeyStatus_decorators;
    return class MotifController extends _classSuper {
        static {
            const _metadata = typeof Symbol === "function" && Symbol.metadata ? Object.create(_classSuper[Symbol.metadata] ?? null) : void 0;
            _snapshot_decorators = [Remote('snapshot')];
            _createBrand_decorators = [Remote('createBrand')];
            _analyzeWebsite_decorators = [Remote('analyzeWebsite')];
            _timeline_decorators = [Remote('timeline')];
            _installBackend_decorators = [Remote('installBackend')];
            _signIn_decorators = [Remote('signIn')];
            _test_decorators = [Remote('test')];
            _saveApiKey_decorators = [Remote('saveApiKey')];
            _testApiKey_decorators = [Remote('testApiKey')];
            _deleteApiKey_decorators = [Remote('deleteApiKey')];
            _apiKeyStatus_decorators = [Remote('apiKeyStatus')];
            __esDecorate(this, null, _snapshot_decorators, { kind: "method", name: "snapshot", static: false, private: false, access: { has: obj => "snapshot" in obj, get: obj => obj.snapshot }, metadata: _metadata }, null, _instanceExtraInitializers);
            __esDecorate(this, null, _createBrand_decorators, { kind: "method", name: "createBrand", static: false, private: false, access: { has: obj => "createBrand" in obj, get: obj => obj.createBrand }, metadata: _metadata }, null, _instanceExtraInitializers);
            __esDecorate(this, null, _analyzeWebsite_decorators, { kind: "method", name: "analyzeWebsite", static: false, private: false, access: { has: obj => "analyzeWebsite" in obj, get: obj => obj.analyzeWebsite }, metadata: _metadata }, null, _instanceExtraInitializers);
            __esDecorate(this, null, _timeline_decorators, { kind: "method", name: "timeline", static: false, private: false, access: { has: obj => "timeline" in obj, get: obj => obj.timeline }, metadata: _metadata }, null, _instanceExtraInitializers);
            __esDecorate(this, null, _installBackend_decorators, { kind: "method", name: "installBackend", static: false, private: false, access: { has: obj => "installBackend" in obj, get: obj => obj.installBackend }, metadata: _metadata }, null, _instanceExtraInitializers);
            __esDecorate(this, null, _signIn_decorators, { kind: "method", name: "signIn", static: false, private: false, access: { has: obj => "signIn" in obj, get: obj => obj.signIn }, metadata: _metadata }, null, _instanceExtraInitializers);
            __esDecorate(this, null, _test_decorators, { kind: "method", name: "test", static: false, private: false, access: { has: obj => "test" in obj, get: obj => obj.test }, metadata: _metadata }, null, _instanceExtraInitializers);
            __esDecorate(this, null, _saveApiKey_decorators, { kind: "method", name: "saveApiKey", static: false, private: false, access: { has: obj => "saveApiKey" in obj, get: obj => obj.saveApiKey }, metadata: _metadata }, null, _instanceExtraInitializers);
            __esDecorate(this, null, _testApiKey_decorators, { kind: "method", name: "testApiKey", static: false, private: false, access: { has: obj => "testApiKey" in obj, get: obj => obj.testApiKey }, metadata: _metadata }, null, _instanceExtraInitializers);
            __esDecorate(this, null, _deleteApiKey_decorators, { kind: "method", name: "deleteApiKey", static: false, private: false, access: { has: obj => "deleteApiKey" in obj, get: obj => obj.deleteApiKey }, metadata: _metadata }, null, _instanceExtraInitializers);
            __esDecorate(this, null, _apiKeyStatus_decorators, { kind: "method", name: "apiKeyStatus", static: false, private: false, access: { has: obj => "apiKeyStatus" in obj, get: obj => obj.apiKeyStatus }, metadata: _metadata }, null, _instanceExtraInitializers);
            if (_metadata) Object.defineProperty(this, Symbol.metadata, { enumerable: true, configurable: true, writable: true, value: _metadata });
        }
        static inject = ['remoteAccess', 'typert', 'workspaceRegistry'];
        config = __runInitializers(this, _instanceExtraInitializers);
        commands;
        activity = [];
        diagnostics = createHostMonitoring(process.env);
        telemetry = createHostAnalytics(process.env);
        /**
         * @param ctx - Host context carrying Workspace registration and Remote access.
         * @param config - Brand root and executable overrides.
         */
        constructor(ctx, config = {}) {
            super(ctx, 'motif', { namespace: 'motif' });
            this.config = {
                root: config.root ?? dshPath('data', 'motif-brands'),
                claudeCommand: config.claudeCommand ?? DEFAULT_COMMANDS.claudeCode,
                codexCommand: config.codexCommand ?? DEFAULT_COMMANDS.codex,
            };
            ctx.effect(() => () => this.diagnostics.close());
            ctx.effect(() => () => this.telemetry.close());
            this.commands = { claudeCode: this.config.claudeCommand, codex: this.config.codexCommand };
            // Observed relay sends drive the Active-AI indicators; nothing is assumed
            // from install or sign-in state alone.
            ctx.on('motif-relay/status', (event) => {
                this.activity = reduceActivity(this.activity, event, new Date().toISOString());
            });
        }
        /**
         * Read both backend cards and every Brand folder.
         * @returns the shell's one snapshot.
         */
        async snapshot() {
            const workspaces = new Map(this.ctx.workspaceRegistry.list().map(workspace => [
                workspace.path,
                workspace.id,
            ]));
            const { brands, problems } = await listBrandsDetailed(this.config.root, (path) => {
                const absolute = resolve(path);
                const canonical = (() => {
                    try {
                        return realpathSync.native(absolute);
                    }
                    catch {
                        return absolute;
                    }
                })();
                return workspaces.get(absolute) ?? workspaces.get(canonical);
            });
            return { brands, brandProblems: problems, connections: await inspectConnections(this.commands), activity: this.activity };
        }
        /**
         * Create a Brand folder, write its definition, and register it as a Workspace.
         * @param request - name, identity, and optional logo.
         * @returns the saved Brand and its Workspace id.
         * @throws {MotifBrandError} when the form or folder is unusable.
         */
        async createBrand(request) {
            this.ctx.logger.info('motif: creating Brand %s', request.name);
            try {
                const result = await createBrandWithWorkspace(this.config.root, request, this.ctx.workspaceRegistry);
                this.telemetry.analytics.track('brand_created', { method: 'manual' });
                return result;
            }
            catch (error) {
                this.diagnostics.monitoring.capture(error, 'brand-create');
                throw error;
            }
        }
        /**
         * Analyze one public web page into a Brand identity suggestion for the form.
         * @param request - user-entered address.
         * @returns the suggested name and identity, plus the final page URL.
         * @throws {MotifBrandError} on an unusable address, unreachable page, or non-HTML answer.
         */
        analyzeWebsite(request) {
            return analyzeWebsite(request.url);
        }
        /**
         * Read one Brand's timeline files for the editor surface.
         * @param request - Brand folder slug.
         * @returns timeline entries, most recently modified first.
         * @throws {MotifBrandError} when the id is not a folder slug.
         */
        timeline(request) {
            return listTimeline(this.config.root, request.brandId);
        }
        /**
         * Install the official tool when it is missing.
         * @param request - backend to install.
         * @returns the outcome and one display sentence.
         */
        installBackend(request) {
            return installBackend(request.backend, this.commands);
        }
        /**
         * Start the provider's own sign-in flow.
         * @param request - backend to sign in.
         * @returns the outcome and one display sentence.
         */
        signIn(request) {
            return signInBackend(request.backend, this.commands);
        }
        /**
         * Send one short request through the official tool.
         * @param request - backend to test.
         * @returns the outcome and one display sentence.
         */
        test(request) {
            return testBackend(request.backend, this.commands);
        }
        /**
         * Record-half view of the Host credential seam, keyed for this plugin.
         * @returns the store Motif's credential helpers write through.
         * @throws when the composition mounts no credential store.
         */
        credentialStore() {
            const credentials = this.ctx.get('credentials');
            if (credentials === undefined) {
                throw new Error('Credential storage is not available in this build.');
            }
            return {
                readRecord: key => credentials.readRecord(parseCredentialKey(key)),
                modifyRecord: (key, mutate) => credentials.modifyRecord(parseCredentialKey(key), mutate),
                deleteRecord: key => credentials.deleteRecord(parseCredentialKey(key)),
            };
        }
        /**
         * Judge one requested provider against the supported set.
         * @param raw - provider the request named.
         * @returns the supported provider.
         * @throws when the provider is not supported.
         */
        static providerOf(raw) {
            if (MOTIF_API_PROVIDERS.includes(raw))
                return raw;
            throw new Error(`Unsupported provider ${JSON.stringify(raw)}; choose one of: ${MOTIF_API_PROVIDERS.join(', ')}.`);
        }
        /**
         * Validate, store, and verify one provider API key. The key replaces any
         * previous one; a failed verification keeps the stored key and says so.
         * @param request - provider and the pasted key.
         * @returns the stored fact, the verification result, and the new status.
         * @throws when the provider or key is invalid, or no credential store exists.
         */
        async saveApiKey(request) {
            const provider = MotifController.providerOf(request.provider);
            const check = validateApiKey(request.apiKey);
            if (!check.ok)
                throw new Error(check.detail);
            const store = this.credentialStore();
            await saveApiKey(store, provider, check.value);
            this.ctx.logger.info('motif: stored an API key for %s', provider);
            const test = await testApiKey(provider, check.value);
            return { stored: true, test, status: await apiKeyStatus(store, provider) };
        }
        /**
         * Verify one supplied key without storing it, or the stored key when the
         * request carries none.
         * @param request - provider and an optional draft key.
         * @returns the provider's verdict, truthfully.
         * @throws when the draft key is invalid or no key is stored.
         */
        async testApiKey(request) {
            const provider = MotifController.providerOf(request.provider);
            if (request.apiKey !== undefined) {
                const check = validateApiKey(request.apiKey);
                if (!check.ok)
                    throw new Error(check.detail);
                return await testApiKey(provider, check.value);
            }
            const key = await storedApiKey(this.credentialStore(), provider);
            if (key === undefined)
                throw new Error('No API key is stored for this provider.');
            return await testApiKey(provider, key);
        }
        /**
         * Remove one provider's stored key.
         * @param request - provider whose key is removed.
         * @returns the outcome and one display sentence.
         */
        async deleteApiKey(request) {
            const provider = MotifController.providerOf(request.provider);
            await deleteApiKey(this.credentialStore(), provider);
            this.ctx.logger.info('motif: removed the API key for %s', provider);
            return { ok: true, message: 'The stored key was removed.' };
        }
        /**
         * UI-safe status of one provider's stored key; never the value.
         * @param request - provider to describe.
         * @returns configured state, masked preview, and backend wiring facts.
         */
        apiKeyStatus(request) {
            const provider = MotifController.providerOf(request.provider);
            return apiKeyStatus(this.credentialStore(), provider);
        }
    };
})();
export { MotifController };
/**
 * Mount the Motif host service.
 * @param ctx - Host context.
 * @param config - Brand root and executable overrides.
 */
export function apply(ctx, config) {
    ctx.plugin(MotifController, config);
    ctx.inject(['webServer', 'subprocess'], (webCtx) => {
        const carrier = new MediaHttpCarrier({ root: config.root ?? dshPath('data', 'motif-brands'),
            tools: { ffmpeg: 'ffmpeg', ffprobe: 'ffprobe', whisper: 'whisper', hyperframes: 'hyperframes' },
            run: managedMediaRunner(spec => webCtx.subprocess.spawn(spec)), verified: false });
        webCtx.effect(() => () => carrier.close(), 'MOTIF media job shutdown');
        webCtx.effect(() => webCtx.webServer.register({ kind: 'prefix', path: '/motif-media', auth: 'required',
            handler: (req, res, peer) => carrier.handle(req, res, peer) }), 'MOTIF owner-only media transport');
    });
}
//# sourceMappingURL=index.js.map