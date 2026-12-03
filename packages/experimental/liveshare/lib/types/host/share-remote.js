/**
 * The owner's share management as one Typert Remote service.
 *
 * Every method delegates to the one {@link OwnerShareOperations} implementation that owns each
 * share-management side effect, so the owner page gains a Remote surface without a second copy.
 * @module @deepseek-ai/dsh-experimental-liveshare/src/host/share-remote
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
import { Remote, TypertRemoteService } from '@deepseek-ai/dsh-typert-protocol';
/**
 * Owner-only Remote surface over the share-management operations.
 *
 * The Gateway decides each call through remote access, so a `share-viewer` Peer is refused before a
 * method runs; the owner Peer reaches the one implementation that owns each share-management side
 * effect. `create` takes its Session as the `sessionId` of its single request object, so the Session
 * resource kind's default resolver names that Session for the call without a reader declared here.
 */
let LiveshareShares = (() => {
    let _classSuper = TypertRemoteService;
    let _instanceExtraInitializers = [];
    let _create_decorators;
    let _addSessions_decorators;
    let _list_decorators;
    let _stop_decorators;
    let _updatePermissions_decorators;
    let _setCapabilities_decorators;
    let _capabilities_decorators;
    let _relay_decorators;
    let _setRelay_decorators;
    let _identity_decorators;
    let _audit_decorators;
    let _testRelay_decorators;
    let _testPublish_decorators;
    return class LiveshareShares extends _classSuper {
        static {
            const _metadata = typeof Symbol === "function" && Symbol.metadata ? Object.create(_classSuper[Symbol.metadata] ?? null) : void 0;
            _create_decorators = [Remote('create')];
            _addSessions_decorators = [Remote('addSessions')];
            _list_decorators = [Remote('list')];
            _stop_decorators = [Remote('stop')];
            _updatePermissions_decorators = [Remote('updatePermissions')];
            _setCapabilities_decorators = [Remote('setCapabilities')];
            _capabilities_decorators = [Remote('capabilities')];
            _relay_decorators = [Remote('relay')];
            _setRelay_decorators = [Remote('setRelay')];
            _identity_decorators = [Remote('identity')];
            _audit_decorators = [Remote('audit')];
            _testRelay_decorators = [Remote('testRelay')];
            _testPublish_decorators = [Remote('testPublish')];
            __esDecorate(this, null, _create_decorators, { kind: "method", name: "create", static: false, private: false, access: { has: obj => "create" in obj, get: obj => obj.create }, metadata: _metadata }, null, _instanceExtraInitializers);
            __esDecorate(this, null, _addSessions_decorators, { kind: "method", name: "addSessions", static: false, private: false, access: { has: obj => "addSessions" in obj, get: obj => obj.addSessions }, metadata: _metadata }, null, _instanceExtraInitializers);
            __esDecorate(this, null, _list_decorators, { kind: "method", name: "list", static: false, private: false, access: { has: obj => "list" in obj, get: obj => obj.list }, metadata: _metadata }, null, _instanceExtraInitializers);
            __esDecorate(this, null, _stop_decorators, { kind: "method", name: "stop", static: false, private: false, access: { has: obj => "stop" in obj, get: obj => obj.stop }, metadata: _metadata }, null, _instanceExtraInitializers);
            __esDecorate(this, null, _updatePermissions_decorators, { kind: "method", name: "updatePermissions", static: false, private: false, access: { has: obj => "updatePermissions" in obj, get: obj => obj.updatePermissions }, metadata: _metadata }, null, _instanceExtraInitializers);
            __esDecorate(this, null, _setCapabilities_decorators, { kind: "method", name: "setCapabilities", static: false, private: false, access: { has: obj => "setCapabilities" in obj, get: obj => obj.setCapabilities }, metadata: _metadata }, null, _instanceExtraInitializers);
            __esDecorate(this, null, _capabilities_decorators, { kind: "method", name: "capabilities", static: false, private: false, access: { has: obj => "capabilities" in obj, get: obj => obj.capabilities }, metadata: _metadata }, null, _instanceExtraInitializers);
            __esDecorate(this, null, _relay_decorators, { kind: "method", name: "relay", static: false, private: false, access: { has: obj => "relay" in obj, get: obj => obj.relay }, metadata: _metadata }, null, _instanceExtraInitializers);
            __esDecorate(this, null, _setRelay_decorators, { kind: "method", name: "setRelay", static: false, private: false, access: { has: obj => "setRelay" in obj, get: obj => obj.setRelay }, metadata: _metadata }, null, _instanceExtraInitializers);
            __esDecorate(this, null, _identity_decorators, { kind: "method", name: "identity", static: false, private: false, access: { has: obj => "identity" in obj, get: obj => obj.identity }, metadata: _metadata }, null, _instanceExtraInitializers);
            __esDecorate(this, null, _audit_decorators, { kind: "method", name: "audit", static: false, private: false, access: { has: obj => "audit" in obj, get: obj => obj.audit }, metadata: _metadata }, null, _instanceExtraInitializers);
            __esDecorate(this, null, _testRelay_decorators, { kind: "method", name: "testRelay", static: false, private: false, access: { has: obj => "testRelay" in obj, get: obj => obj.testRelay }, metadata: _metadata }, null, _instanceExtraInitializers);
            __esDecorate(this, null, _testPublish_decorators, { kind: "method", name: "testPublish", static: false, private: false, access: { has: obj => "testPublish" in obj, get: obj => obj.testPublish }, metadata: _metadata }, null, _instanceExtraInitializers);
            if (_metadata) Object.defineProperty(this, Symbol.metadata, { enumerable: true, configurable: true, writable: true, value: _metadata });
        }
        operations = __runInitializers(this, _instanceExtraInitializers);
        /**
         * @param ctx - Host context that owns the share state and the worker channel.
         * @param operations - Owner operations implemented in the Host's `apply()` closure.
         */
        constructor(ctx, operations) {
            super(ctx, 'liveshareShares');
            this.operations = operations;
        }
        /**
         * Publish one Session and store the share.
         * @param request - Session, title, access, lifetime, and both switches the owner chose.
         * @returns The created share's link and stored values.
         */
        create(request) { return this.operations.create(request); }
        /**
         * Add source Sessions to one share this host already publishes.
         * @param request - Share and the Sessions to add.
         * @returns The source Sessions the share now serves.
         */
        addSessions(request) {
            return this.operations.addSessions(request);
        }
        /**
         * List this host's shares, refreshing titles and Liveshare server authority when this host owns the state.
         * @returns Every share this host publishes.
         */
        list() { return this.operations.list(); }
        /**
         * Stop one share locally, revoke its forks, and delete its row on the Liveshare server when reachable.
         * @param request - Share to stop.
         * @returns Whether the row on the Liveshare server still needs a retry.
         */
        stop(request) { return this.operations.stop(request); }
        /**
         * Change one share's tier, fork switch, or both.
         * @param request - Share and the switches to change.
         * @returns The permissions the share now carries.
         */
        updatePermissions(request) {
            return this.operations.updatePermissions(request);
        }
        /**
         * Replace one share's exposed plugin endpoints.
         * @param request - Share and the selection to store.
         * @returns The capability selection the share now carries.
         */
        setCapabilities(request) {
            return this.operations.setCapabilities(request);
        }
        /**
         * Read the endpoints plugins currently offer.
         * @returns The live offer list.
         */
        capabilities() { return this.operations.capabilities(); }
        /**
         * Read the Liveshare server address the owner saved.
         * @returns The current Liveshare server state, with both address fields absent while none is saved.
         */
        relay() { return this.operations.relay(); }
        /**
         * Choose the Liveshare server address later shares publish to.
         * @param request - Normalized address or null to clear the saved one.
         * @returns The Liveshare server state after the change.
         */
        setRelay(request) { return this.operations.setRelay(request); }
        /**
         * Report this host's owner identity for one Liveshare server address.
         * @param request - Address to report, or the effective one when absent.
         * @returns The owner identity status, without the credential.
         */
        identity(request) {
            return this.operations.identity(request);
        }
        /**
         * Read the Liveshare server's durable audit trail for one share.
         * @param request - Share whose audit is read.
         * @returns The audit events, or a structured failure when the Liveshare server cannot answer.
         */
        audit(request) { return this.operations.audit(request); }
        /**
         * Check that the effective Liveshare server answers at all.
         * @returns The anonymous connectivity result.
         */
        testRelay() { return this.operations.testRelay(); }
        /**
         * Register one throwaway share to check whether this host may publish.
         * @param request - Session the throwaway registration names.
         * @returns The Liveshare server's decision about this host's credential.
         */
        testPublish(request) {
            return this.operations.testPublish(request);
        }
    };
})();
export { LiveshareShares };
//# sourceMappingURL=share-remote.js.map