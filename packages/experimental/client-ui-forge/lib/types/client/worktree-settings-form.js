/** Staged worktree row settings using the shared Plugins form model. */
import { SettingsFormModel } from '@deepseek-ai/dsh-client-ui-primitives';
/** Stages the retain switch until the reader saves it; the draft text is `true` or `false`. */
export class WorktreeSettingsForm {
    form;
    state;
    /** @param scope - Host-backed configuration form of the worktree row. */
    constructor(scope) {
        this.form = new SettingsFormModel(scope, [{
                field: 'retainOnArchive',
                format: value => value === true ? 'true' : 'false',
                parse: text => text === 'true' ? { kind: 'set', value: true } : text === 'false' ? { kind: 'set', value: false } : undefined,
            }]);
        this.state = this.form.bind(() => ({ ...this.form.shell(), retainOnArchive: this.form.field('retainOnArchive') }));
    }
    /**
     * Build the registration face for the row page.
     * @returns draft observable and shared edit/save actions.
     */
    inject() { return { hooks: { worktreeForm: this.state }, ...this.form.actions() }; }
    /** Release the accepted-value subscription. */
    dispose() { this.form.dispose(); }
}
//# sourceMappingURL=worktree-settings-form.js.map