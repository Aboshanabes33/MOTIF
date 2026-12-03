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
import { Deque } from '@deepseek-ai/dsh-deque';
import { principalOf, Remote, TypertRemoteService } from '@deepseek-ai/dsh-typert-protocol';
/** Ordered increments of one stream generation; closing wakes the waiting reader. */
class Follower {
    principal;
    frames = new Deque();
    wake;
    closed = false;
    /** @param principal - the calling Peer's principal; undefined for the owner. */
    constructor(principal) {
        this.principal = principal;
    }
    push(frame) {
        this.frames.pushBack(frame);
        this.wake?.();
    }
    close() {
        this.closed = true;
        this.wake?.();
    }
    /** @returns the oldest queued increment, if any. */
    take() {
        return this.frames.popFront();
    }
    /** @returns a promise settled by the next push or close. */
    wait() {
        return new Promise((resolve) => { this.wake = resolve; });
    }
}
/**
 * Streams start from the current graph; listeners attach before the baseline is read. Every Peer the Remote access
 * policies admit may follow; each frame carries the graph as that Peer may see it, so only the owner receives configured
 * synced values and every other Peer receives schema defaults.
 */
let PluginEvents = (() => {
    let _classSuper = TypertRemoteService;
    let _instanceExtraInitializers = [];
    let _follow_decorators;
    return class PluginEvents extends _classSuper {
        static {
            const _metadata = typeof Symbol === "function" && Symbol.metadata ? Object.create(_classSuper[Symbol.metadata] ?? null) : void 0;
            _follow_decorators = [Remote({ mode: 'stream' })];
            __esDecorate(this, null, _follow_decorators, { kind: "method", name: "follow", static: false, private: false, access: { has: obj => "follow" in obj, get: obj => obj.follow }, metadata: _metadata }, null, _instanceExtraInitializers);
            if (_metadata) Object.defineProperty(this, Symbol.metadata, { enumerable: true, configurable: true, writable: true, value: _metadata });
        }
        static inject = ['clientModules'];
        followers = (__runInitializers(this, _instanceExtraInitializers), new Set());
        /** @param ctx - Host context with the Web client graph. */
        constructor(ctx) {
            super(ctx, 'pluginEvents', { namespace: 'pluginEvents' });
            ctx.effect(() => {
                const offGraph = ctx.clientModules.onGraphChanged(() => { this.publishGraph(); });
                const offRebuilt = ctx.clientModules.onRebuilt((id, rev) => { this.publish({ type: 'rebuilt', id, rev }); });
                return () => {
                    offGraph();
                    offRebuilt();
                    for (const follower of this.followers)
                        follower.close();
                    this.followers.clear();
                };
            }, 'client-hmr: plugin event followers');
        }
        /**
         * Follow Web client graph and rebuild changes; every generation starts with a complete baseline.
         * @param signal - generation cancellation.
         * @returns the baseline followed by ordered increments; the stream ends when the service unloads.
         */
        async *follow(signal) {
            signal.throwIfAborted();
            const follower = new Follower(principalOf(this.ctx.invocation));
            this.followers.add(follower);
            const abort = () => { follower.close(); };
            signal.addEventListener('abort', abort, { once: true });
            try {
                yield { type: 'baseline', graph: this.ctx.clientModules.graphFor(follower.principal) };
                // The increments are yielded from this generator itself, with no delegated generator adding a step before each
                // reaches the Gateway's write queue.
                while (!follower.closed) {
                    const frame = follower.take();
                    if (frame !== undefined)
                        yield frame;
                    else
                        await follower.wait();
                }
            }
            finally {
                signal.removeEventListener('abort', abort);
                this.followers.delete(follower);
                follower.close();
            }
        }
        publish(frame) {
            for (const follower of this.followers)
                follower.push(frame);
        }
        publishGraph() {
            for (const follower of this.followers)
                follower.push({ type: 'graph', graph: this.ctx.clientModules.graphFor(follower.principal) });
        }
    };
})();
export { PluginEvents };
export default PluginEvents;
//# sourceMappingURL=plugin-events.js.map