/**
 * Host Service of CLI app plugins: a plugin registers its third-party CLI, which owns the user's account, once. The
 * Service tells the model the CLI's absolute path in runtime context, runs the plugin's account operations one at a
 * time, and shows the account on the Plugins page. Each plugin keeps its own commands, parsing, and states.
 * @module @deepseek-ai/dsh-cli-account
 */
import { Service } from '@deepseek-ai/cordis';
import z from '@deepseek-ai/schemastery';
import { MAX_TIMER_DELAY_MS } from '@deepseek-ai/dsh-timeout';
import { registerCliPathContext } from "./context.js";
import { CliCommandExecutor } from "./executor.js";
import { CliAccountRuntime, failureDetails } from "./runtime.js";
import { accountText } from "./text.js";
/**
 * Holds what CLI app plugins register: for each plugin, the CLI path the model reads in runtime context, the account
 * operations that run one at a time, and the account the Plugins page shows.
 */
export default class CliAccounts extends Service {
    config;
    static inject = ['subprocess', 'systemPrompt'];
    static Config = z.object({
        commandTimeoutMs: z.number().min(1).max(MAX_TIMER_DELAY_MS).default(30_000),
    });
    constructor(ctx, config) {
        super(ctx, 'cliAccounts');
        this.config = config;
    }
    /**
     * Register the calling plugin's CLI and account: add the CLI's absolute path to required runtime context, run the
     * plugin's account operations one at a time, and show the account on the Plugins page while `connectorAccounts` is
     * loaded. The registration belongs to the calling plugin: unloading that plugin withdraws it, after the active
     * operation and the CLI processes it started have stopped.
     * @param registration - the plugin's CLI, account operations, and Plugins page text.
     * @returns the handle for the plugin's own reads and updates of the account.
     * @throws when the runtime-context name `<name>:cli` is already registered.
     */
    register(registration) {
        const caller = this.ctx;
        const { name, packageName, cli } = registration;
        const text = accountText(registration.dictionaries);
        const runtime = new CliAccountRuntime({
            name,
            account: registration.account,
            check: registration.check,
            cancellable: registration.cancellable,
            authorizationHosts: registration.authorizationHosts,
            perform: (kind, control, signal) => registration.perform(kind, control, signal),
            executor: new CliCommandExecutor(caller.subprocess, {
                program: cli.program, executable: cli.executable, commandTimeoutMs: this.config.commandTimeoutMs,
            }),
            logger: caller.logger,
        });
        const operations = registration.operations(text);
        const copy = registration.copy(text);
        const present = (view) => {
            const display = registration.present(view, text);
            const failure = view.result?.failure;
            if (display.failure === undefined || failure === undefined)
                return display;
            return { ...display, failure: { ...display.failure, details: failureDetails(failure) } };
        };
        // One effect orders the teardown: the page account goes first, then the operation and its processes stop, and
        // the path context goes last.
        const withdraw = caller.effect(function* () {
            yield registerCliPathContext(caller, `${name}:cli`, cli);
            yield () => runtime.dispose();
            const page = caller.inject(['connectorAccounts'], (scope) => {
                scope.effect(() => scope.connectorAccounts.register({ key: packageName, packageName, source: runtime, operations, copy, present }), `${name}: Plugins page account`);
            });
            yield page.dispose;
        }, `cliAccounts.register(${name})`);
        let withdrawn;
        return {
            snapshot: () => runtime.snapshot(),
            publish: (account) => { runtime.publish(account); },
            refresh: () => { runtime.refresh(); },
            // The effect disposer returns nothing once the plugin's unload has run it.
            dispose: () => withdrawn ??= Promise.resolve(withdraw()),
        };
    }
}
//# sourceMappingURL=index.js.map