import z from '@deepseek-ai/schemastery';
import { credentialRef } from '@deepseek-ai/dsh-credentials';
import { extractTextContent } from '@deepseek-ai/dsh-llm/message';
import { DeepSeekFetchApiProvider } from "./fetch.js";
import { DEEPSEEK_DEFAULT_COUNT, DEEPSEEK_SEARCH_REQUESTS_PER_SECOND, DEEPSEEK_WEB_API_BASE_URL, DeepSeekSearchApiProvider, } from "./search.js";
import { isDeepSeekWebAuthReady, } from "./transport.js";
export { DEEPSEEK_FETCH_API_PROVIDER_ID, DeepSeekFetchApiProvider } from "./fetch.js";
export { DEEPSEEK_DEFAULT_COUNT, DEEPSEEK_SEARCH_API_PROVIDER_ID, DEEPSEEK_SEARCH_REQUESTS_PER_SECOND, DEEPSEEK_WEB_API_BASE_URL, DeepSeekSearchApiProvider, mapSearchResponse, } from "./search.js";
/** Cordis plugin name used by loader diagnostics. */
export const name = 'web-deepseek-api';
/** The web seam both providers register into, and the DeepSeek authentication their operations ask for credentials. */
export const inject = ['web', 'deepseekAuth'];
export const Config = z.object({
    count: z.number().step(1).min(1).max(50).default(DEEPSEEK_DEFAULT_COUNT).volatile(),
    searchRequestsPerSecond: z.number().step(1).min(1).default(DEEPSEEK_SEARCH_REQUESTS_PER_SECOND).volatile(),
    sendOriginalQuestion: z.boolean().default(true).volatile(),
    searchBilling: z.union(['auto', 'account', 'api-key']).default('auto').volatile(),
    fetchBilling: z.union(['auto', 'account', 'api-key']).default('auto').volatile(),
    searchBaseURL: z.string().volatile(),
    searchApiKeyEnv: z.string().role('credential-ref').volatile(),
    fetchBaseURL: z.string().volatile(),
    fetchApiKeyEnv: z.string().role('credential-ref').volatile(),
});
/** Path prefix of the Search and Fetch APIs under a DeepSeek origin. */
const TOOLS_PATH = '/v1/tools';
/** Credential reference of the official DeepSeek API key. */
const DEEPSEEK_API_KEY = credentialRef('DEEPSEEK_API_KEY');
/** Rule of an `auto` billing by the credential kind that bills the conversation's model route. */
const CONVERSATION_RULE = {
    'account': 'account-conversation',
    'api-key': 'official-conversation',
    'other': 'other-conversation',
};
/**
 * Launch-environment variable naming the DeepSeek deployment the model routes default to. Without the account route,
 * its origin receives the signed-in account's credential.
 */
const DEEPSEEK_BASE_URL_ENV = 'DEEPSEEK_BASE_URL';
/** Display names, configuration prefix, and operation path of each capability. */
const CAPABILITY = {
    search: { subject: 'Search', prefix: 'search', path: '/search' },
    fetch: { subject: 'Fetch', prefix: 'fetch', path: '/fetch' },
};
/**
 * Read the text of the latest human prompt, the question that triggered the
 * current turn. Injected user-role context carries another source kind.
 * @param session - the initiating Session, when the search runs inside one.
 * @returns the prompt's joined text blocks, or undefined without a prompt.
 */
function latestUserQuestion(session) {
    const prompt = session?.deriveMessages().findLast(message => message.role === 'user' && message.source.kind === 'user');
    if (prompt === undefined)
        return undefined;
    return extractTextContent(prompt.content, { separator: '\n' });
}
/**
 * Register the Search API and Fetch API providers over one live settings section. Each operation reads one settings
 * snapshot and the route of the initiating Session's latest model request; each `ready()` call reads one settings
 * snapshot and the route of the model request being prepared. Both resolve the same ordered credentials.
 * @param ctx - plugin context owning both registrations.
 * @param config - live settings, read once per operation.
 */
export function apply(ctx, config) {
    const own = (capability) => capability === 'search'
        ? { baseURL: config.searchBaseURL.get(), ref: config.searchApiKeyEnv.get(), billing: config.searchBilling.get() }
        : { baseURL: config.fetchBaseURL.get(), ref: config.fetchApiKeyEnv.get(), billing: config.fetchBilling.get() };
    const target = (capability, llmProvider) => resolveTarget(ctx, capability, own(capability), llmProvider);
    const current = (capability) => target(capability, ctx.get('agents')?.currentInitiator()?.session.requestContext()?.provider);
    const ready = (capability) => (llmProvider) => isDeepSeekWebAuthReady(target(capability, llmProvider).auth);
    const searchApi = new DeepSeekSearchApiProvider(() => ({
        ...current('search'),
        count: config.count.get(),
        requestsPerSecond: config.searchRequestsPerSecond.get(),
        ...config.sendOriginalQuestion.get() ? {
            originalQuestion: () => latestUserQuestion(ctx.get('agents')?.currentInitiator()?.session),
        } : {},
    }));
    const fetchApi = new DeepSeekFetchApiProvider(() => current('fetch'));
    ctx.web.registerSearchProvider({
        id: searchApi.id,
        description: searchApi.description,
        available: () => searchApi.available(),
        ready: ready('search'),
        search: (request, signal) => searchApi.search(request, signal),
    });
    ctx.web.registerFetchProvider({
        id: fetchApi.id,
        description: fetchApi.description,
        available: () => fetchApi.available(),
        ready: ready('fetch'),
        fetch: (request, signal) => fetchApi.fetch(request, signal),
    });
}
/**
 * Resolve the ordered credentials and endpoint guidance of one capability without reading credential values.
 * `ctx.deepseekAuth` orders the credential kinds and binds each to the capability's path under the origin of its
 * deployment.
 * @param ctx - context with the DeepSeek authentication service.
 * @param capability - the capability being resolved.
 * @param own - the capability's own base URL and credential reference, where empty values count as unset, and its
 *   billing.
 * @param llmProvider - provider route of the model request the operation serves.
 * @returns the authentication sources and the settings endpoint failures name.
 */
function resolveTarget(ctx, capability, own, llmProvider) {
    const { subject, prefix, path } = CAPABILITY[capability];
    const guidance = (custom) => ({ subject, plugin: name, custom, baseURLField: `${prefix}BaseURL`, apiKeyEnvField: `${prefix}ApiKeyEnv` });
    const ownBaseURL = nonEmpty(own.baseURL), ownRef = nonEmpty(own.ref);
    if (ownBaseURL !== undefined || ownRef !== undefined) {
        const reference = ownRef === undefined ? DEEPSEEK_API_KEY : credentialRef(ownRef);
        const baseURL = ownBaseURL ?? DEEPSEEK_WEB_API_BASE_URL;
        const json = JSON.stringify(reference);
        // A base URL that does not parse, or that embeds credentials, leaves no source, so the provider is unavailable.
        const sources = ctx.deepseekAuth.candidates({
            consumer: name, accepts: ['api-key'], billing: 'api-key',
            destination: { url: `${baseURL.replace(/\/+$/u, '')}${path}` }, connections: { 'api-key': { baseURL, reference } },
        }).filter(isCandidate);
        return { guidance: guidance(true), auth: {
                sources,
                missingCredentialMessage: `DeepSeek ${subject} API sends the API key under ${json} to its own endpoint, and no key is`
                    + ` configured for ${json}. Guide the user to export ${json} in the launching environment, or to correct`
                    + ` ${name}.${prefix}ApiKeyEnv.`,
            } };
    }
    const candidates = ctx.deepseekAuth.candidates({
        consumer: name, accepts: ['account', 'api-key'], billing: own.billing, route: llmProvider,
        destination: { path: `${TOOLS_PATH}${path}` },
    });
    const rule = own.billing !== 'auto' ? own.billing : CONVERSATION_RULE[ctx.deepseekAuth.routeKind(llmProvider) ?? 'other'];
    const ref = candidates.filter(isCandidate).find(candidate => candidate.reference !== undefined)?.reference ?? DEEPSEEK_API_KEY;
    return { guidance: guidance(false), auth: {
            sources: candidates.map(candidate => isCandidate(candidate) ? candidate : unresolved(capability, candidate)),
            missingCredentialMessage: missingMessage(capability, rule, ref),
        } };
}
/** Whether `ctx.deepseekAuth` bound a credential kind to its endpoint, as opposed to a kind whose settings do not resolve. */
function isCandidate(candidate) {
    return !('unresolved' in candidate);
}
/**
 * The source of a credential kind whose model route settings, or whose deployment in `DEEPSEEK_BASE_URL`, do not
 * resolve.
 * @param capability - the capability that stops.
 * @param candidate - the kind and its failure.
 * @returns the source whose diagnostic names what failed and both recoveries.
 */
function unresolved(capability, candidate) {
    return candidate.unresolved === 'deployment'
        ? misconfiguredDeployment(capability, candidate.error)
        : misconfigured(capability, candidate.kind, candidate.error);
}
/**
 * The source of a credential whose model route settings do not resolve.
 * @param capability - the capability that stops.
 * @param kind - the credential kind whose route settings failed.
 * @param error - the route's failure.
 * @returns the source whose diagnostic names the route and both recoveries.
 */
function misconfigured(capability, kind, error) {
    const provider = kind === 'account' ? 'DeepSeek account model provider' : 'DeepSeek API-key model provider';
    const credential = kind === 'account' ? 'the DeepSeek account sign-in' : 'that provider\'s API key';
    return unresolvedSource(capability, `${credential} to the origin of the ${provider}, and that provider's settings do not resolve`, error, 'correct that provider\'s settings on the Models page or in the deployment configuration');
}
/**
 * The source of the signed-in account's credential when `DEEPSEEK_BASE_URL` is not an HTTP(S) URL.
 * @param capability - the capability that stops.
 * @param error - the URL failure.
 * @returns the source whose diagnostic names the variable and both recoveries.
 */
function misconfiguredDeployment(capability, error) {
    return unresolvedSource(capability, `the DeepSeek account sign-in to the origin of ${DEEPSEEK_BASE_URL_ENV}, and that value does not resolve`, error, `correct ${DEEPSEEK_BASE_URL_ENV} in the launching environment`);
}
/** A misconfigured source whose diagnostic names what the operation sends where, the failure, and both recoveries. */
function unresolvedSource(capability, destination, error, recovery) {
    const { subject, prefix } = CAPABILITY[capability];
    return { kind: 'misconfigured', message: `DeepSeek ${subject} API sends ${destination}: ${errorMessage(error)}. ${subject} did not`
            + ` send the request. Guide the user to ${recovery}, or to set ${name}.${prefix}BaseURL and ${name}.${prefix}ApiKeyEnv so`
            + ` ${subject} uses its own endpoint.` };
}
/**
 * Model-facing diagnostic for an operation billed by `rule` that has no credential to send.
 * @param capability - the capability that stops.
 * @param rule - the rule that ordered its credentials.
 * @param keyRef - the reference of the API key the rule tries, or `DEEPSEEK_API_KEY` when it tries none.
 * @returns the diagnostic naming the missing credentials and their recoveries.
 */
function missingMessage(capability, rule, keyRef) {
    const { subject, prefix } = CAPABILITY[capability];
    const ref = JSON.stringify(keyRef);
    const addKey = `add the DeepSeek API key on the Models page or export ${ref} in the launching environment`;
    const billing = `${name}.${prefix}Billing`;
    const settings = 'on the Web search and fetch settings page';
    switch (rule) {
        case 'account-conversation':
            return `DeepSeek ${subject} API uses the DeepSeek account sign-in of this conversation, then the DeepSeek API key, and`
                + ` neither is available: no signed-in DeepSeek account is available, and no key is configured for ${ref}. Guide the`
                + ` user to sign in to DeepSeek, or to ${addKey}.`;
        case 'official-conversation':
            return `DeepSeek ${subject} API uses the DeepSeek API key, as this conversation's model provider does, and no key is`
                + ` configured for ${ref}. Guide the user to ${addKey}, or to sign in to DeepSeek and set ${billing} to "account"`
                + ` ${settings}.`;
        case 'other-conversation':
            return `DeepSeek ${subject} API uses the DeepSeek API key, then the DeepSeek account sign-in, and neither is available:`
                + ` no key is configured for ${ref}, and no signed-in DeepSeek account is available. Guide the user to ${addKey}, or`
                + ' to sign in to DeepSeek.';
        case 'account':
            return `DeepSeek ${subject} API bills only the signed-in DeepSeek account, and no signed-in DeepSeek account is`
                + ` available. ${subject} did not send the request. Guide the user to sign in to DeepSeek, or to set ${billing} to`
                + ` "api-key" or "auto" ${settings}.`;
        case 'api-key':
            return `DeepSeek ${subject} API bills only the DeepSeek API key, and no key is configured for ${ref}. Guide the user to`
                + ` ${addKey}, or to set ${billing} to "account" or "auto" ${settings}.`;
        /* v8 ignore next -- the switch is exhaustive. */
        default: return assertNever(rule);
    }
}
/** The message of a thrown value. */
function errorMessage(error) {
    return error instanceof Error ? error.message : String(error);
}
/** A string with content, or undefined for an absent or empty value. */
function nonEmpty(value) {
    return value !== undefined && value.length > 0 ? value : undefined;
}
/* v8 ignore start -- reached only by a value outside a closed union, which the compiler rejects. */
/** Reject an unhandled member of a closed union. */
function assertNever(value) {
    throw new Error(`web-deepseek-api: unexpected value ${String(value)}`);
}
/* v8 ignore stop */
//# sourceMappingURL=index.js.map