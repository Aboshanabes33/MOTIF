/** Shared CUA tool execution, application consent, and object-runtime integration. */
import { join } from 'node:path';
import { Buffer } from 'node:buffer';
import { tmpdir } from 'node:os';
import { withFileLock } from '@deepseek-ai/dsh-atomic-write';
import Schema from '@deepseek-ai/schemastery';
import { admitEncodedImages } from '@deepseek-ai/dsh-attachment';
import { z } from 'zod';
import { NativeClient, NativeError } from "./native-client.js";
import { MouseControl } from "./mouse-control.js";
import { withSystemPointerGuidance } from "./guidance.js";
import { CuaPermissionStore } from "./permission-store.js";
import { ApplicationAuthorizationResult, installCuaAccess } from "./access.js";
import { ApplicationIcon, AppResult, NativeScreenshotResult, Request, SystemPointerRequest } from "./protocol.js";
import { CuaConfigFields } from "./config.js";
import { fixedScreenshotTarget, installCuaTools } from "./tool-registration.js";
import { CuaCoordinates } from "./coordinates.js";
import { observeNativeWindows } from "./native-observation.js";
import { ToolArgsError, ToolContextUnavailableError } from '@deepseek-ai/dsh-tools';
import { brandString } from '@deepseek-ai/dsh-brand';
export { CuaAccess } from "./access.js";
/** Validate shared configuration for native providers. */
export const CuaConfig = Schema.object(CuaConfigFields);
function executionAgent(execution) {
    if (!execution.agent)
        throw new ToolContextUnavailableError('dsh-cua requires an agent-owned execution');
    return execution.agent;
}
/**
 * Describe one request issue for the model. A union that no accepted form matches lists each form's own
 * issues, so the model learns which field to add or remove, such as a missing `params.y`.
 * @param issue - one issue from parsing the request.
 * @param base - path of the value the issue belongs to.
 * @returns a single-line violation naming the field and the reason.
 */
function requestViolation(issue, base = []) {
    const path = [...base, ...issue.path];
    const field = path.length > 0 ? path.map(String).join('.') : 'arguments';
    if (issue.code !== 'invalid_union' || issue.errors.length === 0)
        return `${field}: ${issue.message}`;
    const forms = issue.errors.map(form => `(${form.map(nested => requestViolation(nested, path)).join('; ')})`);
    return `${field}: matches none of the accepted forms: ${forms.join(' or ')}`;
}
/** Parse the tool request; refinements the parameter schema cannot express fail as argument errors. */
function parseRequest(schema, args) {
    const parsed = schema.safeParse(args);
    if (!parsed.success)
        throw new ToolArgsError(parsed.error.issues.map(issue => requestViolation(issue)));
    return parsed.data;
}
/** Native cancellation after the caller cancelled keeps its diagnostic; the tool registry records it as `ABORTED`. */
function callerCancelled(error) {
    const cancelled = new Error(error.message, { cause: error });
    cancelled.name = 'AbortError';
    return cancelled;
}
const nativeDiscoveryRows = z.array(z.record(z.string(), z.json()));
/** Native values stay available to programs; only metadata and the stored image enter model content. */
function renderResult(args, value) {
    if (args.method !== 'screenshot')
        return [{ type: 'text', text: JSON.stringify(value) }];
    const { data: _data, mimeType: _mimeType, attachment, ...metadata } = value;
    return [{ type: 'text', text: JSON.stringify(metadata) }, { type: 'image', attachment }];
}
/** Resolve the attachment store and the request-image target before requesting a screenshot. */
async function screenshotStore(ctx, execution, configured) {
    const attachments = ctx.get('attachments');
    if (!attachments)
        throw new ToolContextUnavailableError('CUA screenshots require an attachment store');
    if (configured !== undefined) {
        return { attachments, target: (image) => fixedScreenshotTarget(configured, image) };
    }
    const agent = execution.agent;
    const routed = agent.session.requestHeader()?.config;
    const provider = routed?.provider ?? agent.options.provider;
    const model = routed?.model ?? agent.options.model;
    const llm = ctx.get('llm');
    if (provider === undefined || model === undefined || llm === undefined) {
        throw new ToolContextUnavailableError('CUA screenshot model route could not be resolved');
    }
    const info = await llm.resolveModelInfo(provider, model, execution.signal);
    execution.signal.throwIfAborted();
    if (!info.inputModalities?.includes('image')) {
        throw new NativeError('MODEL_DOES_NOT_SUPPORT_IMAGES', `CUA screenshots require model "${model}" to declare image input`);
    }
    return { attachments, target: (image) => llm.imageRequestTarget(provider, model, image) };
}
/**
 * Install authorized CUA calls and Agent-owned native connections.
 * @param ctx - Provider context with computer-use, subprocess, tools, prompt, and Agent services.
 * @param config - Validated resource limits and live application grants.
 * @param backend - Platform-owned executable, connection factory, and instructions.
 */
export function installCua(ctx, config, backend) {
    const { helperPath } = backend;
    const systemPointer = backend.capabilities.systemPointer === true;
    const mouseControl = systemPointer ? new MouseControl(ctx, config.requireSystemPointerApproval) : undefined;
    const requestSchema = systemPointer ? SystemPointerRequest : Request;
    const formatGuidance = (text) => {
        const instructions = systemPointer ? withSystemPointerGuidance(text) : text;
        return `${instructions}\n\nAX read defaults: maxElements=${config.maxElements}, maxDepth=${config.maxDepth}.\n\nMaximum click holdMs: ${config.maxClickHoldMs} ms.`;
    };
    const guidance = formatGuidance(backend.getGuidance('raw'));
    const programGuidance = formatGuidance(backend.getGuidance('standalone'));
    const native = {
        helperPath, cwd: process.cwd(), timeoutMs: config.timeoutMs, axTimeoutMs: config.axTimeoutMs,
        connectTimeoutMs: config.connectTimeoutMs, screenshotTimeoutMs: config.screenshotTimeoutMs,
        maxRequestBytes: config.maxRequestBytes, maxResponseBytes: config.maxResponseBytes, graceMs: config.graceMs,
        textEventIntervalMs: config.textEventIntervalMs, maxClickHoldMs: config.maxClickHoldMs,
    };
    const access = installCuaAccess(ctx, {
        native, createChannel: backend.createChannel,
        permissionParameters: backend.permissionParameters,
        store: new CuaPermissionStore(ctx, config.allowedApps.map(grant => ({ ...grant, id: grant.id })), config.timeoutMs),
    });
    const clients = new Map();
    const lifetime = new AbortController();
    const pending = new Map();
    const ownerCleanups = new Map();
    const closedOwners = new WeakSet();
    function ownerFor(agent) {
        if (closedOwners.has(agent) || ctx.agents.get(agent.id) !== agent)
            throw new ToolContextUnavailableError('dsh-cua agent has been disposed');
        const existing = ownerCleanups.get(agent);
        if (existing)
            return existing;
        const controller = new AbortController();
        let closing;
        const close = () => {
            closedOwners.add(agent);
            controller.abort();
            return closing ??= Promise.resolve().then(async () => {
                try {
                    await clients.get(agent)?.dispose();
                }
                finally {
                    await Promise.allSettled([...pending].filter(([, owner]) => owner === agent).map(([task]) => task));
                    clients.delete(agent);
                    access.forget(agent);
                    ownerCleanups.delete(agent);
                }
            });
        };
        const release = agent.ctx.effect(() => close, 'dsh-cua.agent');
        const owner = { close, release, signal: controller.signal, coordinates: new CuaCoordinates() };
        ownerCleanups.set(agent, owner);
        return owner;
    }
    ctx.effect(function* () {
        yield ctx.computerUse.register(brandString('dsh-cua'));
        yield async () => {
            lifetime.abort();
            const permissions = Promise.allSettled([access.dispose()]);
            await Promise.allSettled(pending.keys());
            const owners = [...ownerCleanups.values()];
            const results = await Promise.allSettled(owners.map(owner => owner.close()));
            const releases = await Promise.allSettled(owners.map(owner => owner.release()));
            const errors = [];
            for (const result of [...await permissions, ...results, ...releases])
                if (result.status === 'rejected')
                    errors.push(result.reason);
            if (errors.length > 0)
                throw new AggregateError(errors, 'dsh-cua helper cleanup failed');
        };
        const callNative = async (request, execution, useSystemPointer) => {
            const { method, params: parsedParams } = request;
            const params = execution.coordinates.parameters(request);
            const agent = execution.agent;
            const signal = execution.signal;
            signal.throwIfAborted();
            const client = execution.nativeClient;
            // Earlier helpers accept an explicit false only for mouseMove.
            if (method !== 'mouseMove' && !useSystemPointer)
                delete params.useSystemPointer;
            else if (useSystemPointer !== undefined)
                params.useSystemPointer = useSystemPointer;
            if (method === 'sendKeyEvent' && backend.sendKeyEvent)
                return backend.sendKeyEvent(client, params, execution);
            if (method === 'toggleMouse' && useSystemPointer && params.direction === 'down')
                mouseControl?.trackPress(agent, client);
            const nativeParams = method === 'findApps'
                ? { ...params, maxAppMatches: config.maxAppMatches }
                : method === 'paste'
                    ? { ...params, maxClipboardBytes: config.maxClipboardBytes, pasteReadTimeoutMs: config.pasteReadTimeoutMs,
                        maxElements: config.maxElements, maxDepth: config.maxDepth }
                    : method === 'getState'
                        ? { maxElements: config.maxElements, maxDepth: config.maxDepth, ...params }
                        : method === 'drag' ? { ...params, durationMs: config.dragDurationMs, steps: config.dragSteps }
                            : params;
            const requestNative = () => client.request(method, nativeParams, signal, execution.callId);
            if (method === 'screenshot') {
                const { attachments, target } = await screenshotStore(ctx, execution, config.screenshotTarget);
                const screenshot = NativeScreenshotResult.parse(await requestNative());
                if (screenshot.windowId !== parsedParams.windowId)
                    throw new NativeError('NATIVE_PROTOCOL', 'Native screenshot belongs to another window');
                signal.throwIfAborted();
                const stage = async (name, operation) => {
                    try {
                        return await operation();
                    }
                    catch (error) {
                        signal.throwIfAborted();
                        const code = attachments.isAttachmentError(error) ? error.code : 'SCREENSHOT_IMAGE_FAILED';
                        const summary = error instanceof Error ? error.message.slice(0, 300) : 'Image processing failed';
                        const cause = error instanceof Error && error.cause instanceof Error ? ` Cause: ${error.cause.message.slice(0, 300)}` : '';
                        throw new NativeError(code, `Screenshot ${name} failed for window ${screenshot.windowId} `
                            + `(${screenshot.pixelWidth}x${screenshot.pixelHeight}, ${screenshot.data.length} encoded bytes): `
                            + `${summary}${cause} No screenshot was delivered; capture fresh state before using image coordinates.`, { cause: error });
                    }
                };
                const refs = await stage('image admission', () => admitEncodedImages(attachments, [{ data: screenshot.data, mediaType: screenshot.mimeType }]));
                signal.throwIfAborted();
                let attachment = refs[0];
                const original = attachment.originalDimensions ?? attachment;
                if (original.width !== screenshot.pixelWidth || original.height !== screenshot.pixelHeight) {
                    throw new NativeError('NATIVE_PROTOCOL', 'Native screenshot dimensions disagree with its decoded image');
                }
                const image = await stage('model image preparation', () => attachments.readImageRequest(attachment, target(attachment), signal));
                signal.throwIfAborted();
                if (image.width !== attachment.width || image.height !== attachment.height) {
                    attachment = await stage('image storage', () => attachments.saveImage({ data: image.data, mediaType: image.mediaType }));
                    signal.throwIfAborted();
                }
                execution.coordinates.screenshot(parsedParams.appHandle, screenshot.windowId, screenshot.bounds, image);
                return { ...screenshot, mimeType: image.mediaType, data: Buffer.from(image.data).toString('base64'),
                    pixelWidth: image.width, pixelHeight: image.height, coordinateSpace: 'screenshot-pixels', attachment };
            }
            const result = method === 'paste'
                ? await withFileLock(join(tmpdir(), 'dsh-cua-system-clipboard'), requestNative, { waitMs: config.timeoutMs, signal })
                : await requestNative();
            if (method === 'getApp') {
                const prepared = AppResult.parse(result);
                const { authorization, applicationIcon } = z.object({ authorization: ApplicationAuthorizationResult,
                    applicationIcon: ApplicationIcon.optional(),
                }).parse(result);
                await access.select(agent, client, prepared.appHandle, authorization, signal, applicationIcon);
                signal.throwIfAborted();
                const selected = prepared.running
                    ? prepared
                    : AppResult.parse(await access.run(client, prepared.appHandle, signal, signal => client.request('launchApp', { appHandle: prepared.appHandle }, signal, execution.callId)));
                if (selected.appHandle !== prepared.appHandle)
                    throw new NativeError('NATIVE_PROTOCOL', 'Launched application has another handle');
                return selected;
            }
            signal.throwIfAborted();
            if ((method === 'listApps' || method === 'findApps') && !backend.acceptsPidSelector) {
                return nativeDiscoveryRows.parse(result).map(({ pid: _pid, ...record }) => record);
            }
            if (method === 'getCapabilities') {
                const runtime = z.record(z.string(), z.json()).parse(result);
                const capabilities = backend.capabilities;
                return {
                    ...runtime,
                    platform: capabilities.platform, systemPointer,
                    methods: [...capabilities.methods],
                    appLevelAccessibility: capabilities.appLevelAccessibility,
                    keyboard: [...capabilities.keyboard],
                    browser: capabilities.browser,
                    coordinateSpace: capabilities.coordinateSpace,
                };
            }
            if (request.method === 'getState' || request.method === 'listWindows') {
                return observeNativeWindows(request, result, execution.coordinates);
            }
            return result;
        };
        const tool = {
            name: 'cua',
            description: 'Inspect desktop access, select an application and window, read AX state, capture screenshots or dispatch input. Use appHandle from getApp; verify actions by reading fresh state.',
            parameters: { ...z.record(z.string(), z.json()).parse(z.toJSONSchema(requestSchema)), type: 'object' },
            output: { schema: {}, render: renderResult },
            async execute(args, execution) {
                const request = parseRequest(requestSchema, args);
                const agent = executionAgent(execution);
                execution.signal.throwIfAborted();
                lifetime.signal.throwIfAborted();
                const owner = ownerFor(agent);
                const signal = AbortSignal.any([execution.signal, lifetime.signal, owner.signal]);
                signal.throwIfAborted();
                const operation = (async () => {
                    const previous = clients.get(agent);
                    if (previous?.disposed) {
                        try {
                            await previous.dispose();
                        }
                        catch (error) {
                            // Retire the settled failed connection even when native cleanup could
                            // not be acknowledged. This call reports failure; a later selection
                            // may connect afresh, but must never reuse its handles or coordinates.
                            if (clients.get(agent) === previous) {
                                clients.delete(agent);
                                access.forget(agent);
                                owner.coordinates = new CuaCoordinates();
                            }
                            throw error;
                        }
                    }
                    signal.throwIfAborted();
                    let client = clients.get(agent);
                    if ('appHandle' in request.params && !client) {
                        throw new NativeError('APP_ACCESS_REQUIRED', 'Select the application with getApp before reading or controlling it');
                    }
                    if (!client || (client.disposed && !('appHandle' in request.params))) {
                        client = new NativeClient(ctx, native, backend.createChannel, (message) => { ctx.logger.debug(message); });
                        clients.set(agent, client);
                        owner.coordinates = new CuaCoordinates();
                    }
                    const nativeClient = client;
                    const route = request.method === 'mouseMove' || request.method === 'drag' || request.method === 'toggleMouse'
                        ? mouseControl?.resolve(agent, 'useSystemPointer' in request.params && request.params.useSystemPointer === true)
                        : undefined;
                    if (route?.prepare)
                        owner.coordinates.parameters(request);
                    const dispatch = async (signal) => {
                        const scoped = { ...execution, agent, signal, nativeClient, coordinates: owner.coordinates };
                        const result = await callNative(request, scoped, route?.useSystemPointer);
                        signal.throwIfAborted();
                        return result;
                    };
                    return 'appHandle' in request.params
                        ? access.run(nativeClient, request.params.appHandle, signal, dispatch, route?.prepare)
                        : dispatch(signal);
                })();
                pending.set(operation, agent);
                try {
                    return await operation;
                }
                catch (error) {
                    if (execution.signal.aborted && error instanceof NativeError && error.code === 'NATIVE_CANCELLED')
                        throw callerCancelled(error);
                    throw error;
                }
                finally {
                    pending.delete(operation);
                }
            },
        };
        yield installCuaTools(ctx, config, tool, guidance, programGuidance);
    }, 'dsh-cua.runtime');
}
/** Host marker for the optional Client contribution; platform providers install native execution separately. */
export function apply() { }
//# sourceMappingURL=index.js.map