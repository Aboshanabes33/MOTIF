import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import styles from './MotifSection.module.css';
import { useState, useSyncExternalStore } from 'react';
/** Uses the existing Host-backed preference that already gates real Harness tools. */
export function useDeveloperMode(preference) {
    return useSyncExternalStore(preference?.enabled.subscribe ?? (() => () => { }), preference?.enabled.getSnapshot ?? (() => false), () => false);
}
export function DeveloperModeSection({ preference }) {
    const enabled = useDeveloperMode(preference);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState();
    return _jsxs("section", { className: styles.root, "aria-label": "MOTIF mode", style: { padding: 24, minWidth: 0, width: '100%', boxSizing: 'border-box' }, children: [_jsx("h2", { children: "Developer Mode" }), _jsx("p", { children: "Use the full Harness interface and developer tools. Brands, sessions and connections stay in the same app." }), _jsx("button", { className: styles.primary, style: { minHeight: 44, alignSelf: 'flex-start' }, type: "button", role: "switch", "aria-checked": enabled, disabled: !preference || busy, onClick: () => {
                    if (!preference)
                        return;
                    setBusy(true);
                    setError(undefined);
                    void preference.setEnabled(!enabled).catch((reason) => {
                        setError(reason instanceof Error ? reason.message : 'Mode was not saved');
                    }).finally(() => { setBusy(false); });
                }, children: busy ? 'Saving mode...' : enabled ? 'Return to MOTIF Mode' : 'Switch to Developer Mode' }), error && _jsx("p", { role: "alert", children: error })] });
}
//# sourceMappingURL=DeveloperMode.js.map