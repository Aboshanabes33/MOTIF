/**
 * Host plugin importing a DeepSeek chat export (chat.deepseek.com
 * `deepseek_data-*.zip`) uploaded by the browser as stored DSH Sessions in a
 * chosen Workspace. The upload is processed in memory and never written to disk.
 * @module @deepseek-ai/dsh-deepseek-chat-import
 */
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
import { randomUUID } from 'node:crypto';
import Schema from '@deepseek-ai/schemastery';
import { principalOf, Remote, RemoteError, TypertRemoteService } from '@deepseek-ai/dsh-typert-protocol';
import { importDeepseekChatExport } from "./importer.js";
import { UPLOAD_PATH } from "./protocol.js";
import { createUploadRoute } from "./upload.js";
export { ExportEntryError, ExportSourceError } from "./archive.js";
export { ExportConversationError } from "./conversation.js";
let DeepseekChatImportService = (() => {
    let _classSuper = TypertRemoteService;
    let _instanceExtraInitializers = [];
    let _limits_decorators;
    return class DeepseekChatImportService extends _classSuper {
        static {
            const _metadata = typeof Symbol === "function" && Symbol.metadata ? Object.create(_classSuper[Symbol.metadata] ?? null) : void 0;
            _limits_decorators = [Remote];
            __esDecorate(this, null, _limits_decorators, { kind: "method", name: "limits", static: false, private: false, access: { has: obj => "limits" in obj, get: obj => obj.limits }, metadata: _metadata }, null, _instanceExtraInitializers);
            if (_metadata) Object.defineProperty(this, Symbol.metadata, { enumerable: true, configurable: true, writable: true, value: _metadata });
        }
        config = __runInitializers(this, _instanceExtraInitializers);
        static inject = ['typert', 'connection', 'sessionPersistence', 'workspaceRegistry'];
        static Config = Schema.object({
            maxSessions: Schema.natural().min(1).default(1000)
                .description('Most Sessions one import writes, choosing the conversations the export index lists as most recently updated.'),
            maxUploadBytes: Schema.natural().min(1).default(512 * 1024 * 1024)
                .description('Largest export archive, in bytes, one upload may carry; the whole archive is held in memory while it is imported.'),
            maxEntryBytes: Schema.natural().min(1).default(256 * 1024 * 1024)
                .description('Largest declared uncompressed size, in bytes, of one archive entry; larger entries are not decompressed.'),
            maxTitleBytes: Schema.natural().min(1).default(80)
                .description('Largest UTF-8 size, in bytes, of an imported title; keep it equal to the session-title maxTitleBytes.'),
        });
        /** The running import, which owns the single import slot. */
        active;
        constructor(ctx, config) {
            super(ctx, 'deepseekChatImport', { namespace: 'deepseekChatImport' });
            this.config = config;
            const route = createUploadRoute({
                maxUploadBytes: config.maxUploadBytes,
                claim: () => this.claim(),
                // The registry lookup validates the wire id; an unknown id answers undefined.
                workspace: id => ctx.workspaceRegistry.get(id),
                import: (archive, workspace, onProgress, signal) => importDeepseekChatExport({
                    persistence: ctx.sessionPersistence,
                    projectionCache: ctx.get('sessionProjectionCache'),
                    attachments: ctx.get('attachments'),
                    workspaceRegistered: id => ctx.workspaceRegistry.get(id) !== undefined,
                    createId: () => randomUUID(),
                    warn: (message) => { ctx.logger.warn(message); },
                }, {
                    archive,
                    workspace,
                    limits: { maxSessions: config.maxSessions, maxEntryBytes: config.maxEntryBytes, maxTitleBytes: config.maxTitleBytes },
                    onProgress,
                }, signal),
                failed: (error) => { ctx.logger.error('deepseek-chat-import: import failed', error); },
            });
            ctx.effect(() => ctx.connection.fetch.register({ path: UPLOAD_PATH, methods: ['POST'], requestBody: 'streaming', fetch: route }), 'deepseek-chat-import: upload route');
            ctx.effect(() => async () => {
                // Unloading cancels the running import and completes only after it stops writing.
                this.active?.controller.abort();
                await this.active?.settled;
            }, 'deepseek-chat-import: running import');
        }
        /**
         * Report the limits the browser checks before uploading. Only the owner may
         * import, so every other principal is refused.
         * @param signal - Client cancellation or Remote withdrawal.
         * @returns the largest accepted archive size.
         * @throws {RemoteError} `deepseekChatImport/owner-only` for a caller that is not the owner.
         */
        limits(signal) {
            signal.throwIfAborted();
            if (principalOf(this.ctx.invocation) !== undefined) {
                throw new RemoteError('deepseekChatImport/owner-only', 'only the owner may import DeepSeek chat exports', {});
            }
            return { maxUploadBytes: this.config.maxUploadBytes };
        }
        claim() {
            if (this.active !== undefined)
                return undefined;
            const controller = new AbortController();
            const { promise: settled, resolve: settle } = Promise.withResolvers();
            this.active = { controller, settled };
            return {
                signal: controller.signal,
                release: () => {
                    this.active = undefined;
                    settle();
                },
            };
        }
    };
})();
/** Serves the owner-only export upload route and the limits the browser checks first. */
export default DeepseekChatImportService;
//# sourceMappingURL=index.js.map