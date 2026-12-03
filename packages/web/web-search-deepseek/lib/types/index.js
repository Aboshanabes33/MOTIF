import z from '@deepseek-ai/schemastery';
import { credentialRef } from '@deepseek-ai/dsh-credentials';
import { launchEnvironmentOf } from '@deepseek-ai/dsh-launch-environment';
import { DeepSeekSearchProvider, DEEPSEEK_DEFAULT_API_VERSION, DEEPSEEK_DEFAULT_BASE_URL, DEEPSEEK_DEFAULT_MAX_TOKENS, DEEPSEEK_DEFAULT_MAX_USES, DEEPSEEK_DEFAULT_MODEL, } from "./provider.js";
export { DeepSeekSearchProvider, DEEPSEEK_DEFAULT_API_VERSION, DEEPSEEK_DEFAULT_BASE_URL, DEEPSEEK_DEFAULT_MAX_TOKENS, DEEPSEEK_DEFAULT_MAX_USES, DEEPSEEK_DEFAULT_MODEL, DEEPSEEK_PROVIDER_ID, } from "./provider.js";
/** Cordis plugin name used by loader diagnostics. */
export const name = 'web-search-deepseek';
/** The web seam this provider registers into, and the DeepSeek authentication its searches ask for credentials. */
export const inject = ['web', 'deepseekAuth'];
const DEFAULT_API_KEY_ENV = 'DEEPSEEK_API_KEY';
export const Config = z.object({
    apiKey: z.string().role('secret').volatile(),
    apiKeyEnv: z.string().role('credential-ref').default(DEFAULT_API_KEY_ENV).volatile(),
    // Declared here rather than only at the use site: a configuration surface
    // renders the resolved section, so a default the schema does not carry reads
    // there as no value at all.
    baseURL: z.string().volatile(),
    model: z.string().default(DEEPSEEK_DEFAULT_MODEL).volatile(),
    apiVersion: z.string().default(DEEPSEEK_DEFAULT_API_VERSION).volatile(),
    maxTokens: z.number().step(1).min(1).default(DEEPSEEK_DEFAULT_MAX_TOKENS).volatile(),
    maxUses: z.number().step(1).min(1).default(DEEPSEEK_DEFAULT_MAX_USES).volatile(),
});
/**
 * Auxiliary-search endpoint, independent of the conversation adapter's
 * `$DEEPSEEK_BASE_URL` and selected protocol.
 */
const SEARCH_BASE_URL_ENV = 'DEEPSEEK_SEARCH_BASE_URL';
/** Settings namespace carrying this provider's endpoint, model, and key reference. */
export const WEB_SEARCH_DEEPSEEK_SETTINGS_NAMESPACE = 'web-search-deepseek';
/**
 * Project one resolved section into the options the provider serves its next
 * search with. Environment fallbacks stay here rather than in the provider:
 * every value it reads is already fully defaulted.
 * @param ctx - plugin context supplying the DeepSeek authentication, the Agent registry, and the environment.
 * @param config - the currently authoritative section.
 * @returns options for one search.
 */
function resolveOptions(ctx, config) {
    const reference = credentialRef(config.apiKeyEnv);
    const literalApiKey = config.apiKey !== undefined && config.apiKey.length > 0
        ? config.apiKey
        : undefined;
    const baseURL = config.baseURL
        ?? launchEnvironmentOf(ctx).get(SEARCH_BASE_URL_ENV)?.value
        ?? DEEPSEEK_DEFAULT_BASE_URL;
    const authRequest = (route, endpoint) => {
        // The account sign-in pays only for a conversation on the account route, and only through that route.
        const accountConversation = ctx.deepseekAuth.routeKind(route) === 'account';
        if (literalApiKey !== undefined && !accountConversation)
            return undefined;
        return {
            consumer: name,
            // A literal key is this provider's own credential, so beside it only the account sign-in is asked for.
            accepts: literalApiKey === undefined ? ['account', 'api-key'] : ['account'],
            billing: accountConversation ? 'auto' : 'api-key',
            route,
            destination: { url: endpoint },
            // The referenced key is this provider's own too: it goes to the search endpoint, whatever the API-key route uses.
            connections: { 'api-key': { baseURL, reference } },
            // Official DeepSeek expects `x-api-key`; an Anthropic-compatible proxy may expect `Authorization: Bearer`.
            apiKeyHeaders: ['x-api-key', 'authorization'],
        };
    };
    return {
        ...literalApiKey === undefined ? {} : { apiKey: literalApiKey },
        authRequest,
        authorize: async (endpoint, signal) => {
            // The latest request context names the route that served the model
            // request which called this search, as account sign-out reads it.
            const route = ctx.get('agents')?.currentInitiator()?.session.requestContext()?.provider;
            const request = authRequest(route, endpoint);
            return request === undefined ? undefined : await ctx.deepseekAuth.authorize(request, signal);
        },
        apiKeyEnv: reference,
        baseURL,
        model: config.model,
        apiVersion: config.apiVersion,
        maxTokens: config.maxTokens,
        maxUses: config.maxUses,
        recordRequest: (request) => {
            ctx.get('agents')?.currentInitiator()?.session.append('web/deepseek-search-llm-request', request);
        },
    };
}
/**
 * Whether the search a model request on `route` would make has a credential, checked in the order
 * the search resolves them: on the account route the account sign-in, when the search endpoint has the
 * origin of that route's base URL, then the API key. A route whose settings do not resolve, or a failed
 * read, answers false, because the search fails there instead of trying the next credential. Only
 * presence is checked: the API key's value is not read and the endpoint is not contacted, so a wrong
 * key or an endpoint without native search still counts as configured.
 * @param ctx - plugin context supplying the DeepSeek authentication.
 * @param options - options the next search would use.
 * @param route - provider route of the model request being assembled.
 * @returns whether the account sign-in or an API key is available to that search.
 */
async function searchConfigured(ctx, options, route) {
    const request = options.authRequest(route, `${options.baseURL}/messages`);
    for (const candidate of request === undefined ? [] : ctx.deepseekAuth.candidates(request)) {
        // The search stops at a route whose settings do not resolve before it reads any credential.
        if ('unresolved' in candidate)
            return false;
        try {
            if (await candidate.configured())
                return true;
        }
        catch (_unreadableCredential) {
            return false; /* The search fails on this read before it tries the next credential. */
        }
    }
    return options.apiKey !== undefined;
}
/**
 * Register the DeepSeek search provider with `ctx.web`. Its `ready()` answers whether a
 * search for a model request on the given route would have a credential to send.
 */
export function apply(ctx, config) {
    const options = () => resolveOptions(ctx, {
        apiKey: config.apiKey.get(), apiKeyEnv: config.apiKeyEnv.get(), baseURL: config.baseURL.get(), model: config.model.get(),
        apiVersion: config.apiVersion.get(), maxTokens: config.maxTokens.get(), maxUses: config.maxUses.get(),
    });
    const provider = new DeepSeekSearchProvider(options);
    ctx.web.registerSearchProvider({
        id: provider.id,
        description: provider.description,
        available: () => provider.available(),
        ready: llmProvider => searchConfigured(ctx, options(), llmProvider),
        search: (request, signal) => provider.search(request, signal),
    });
}
//# sourceMappingURL=index.js.map