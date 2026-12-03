import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { MediaWorkbench } from "./MediaWorkbench.js";
import { useDeveloperMode } from "./DeveloperMode.js";
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import styles from './MotifSection.module.css';
import { MAX_LOGO_BYTES, validateLogoBytes } from "./logo.js";
const FALLBACK_IDENTITY = {
    primary: '#0F5C4B',
    accent: '#E8C57C',
    light: '#F7F4EC',
    dark: '#141414',
    latinFont: 'Space Grotesk',
    arabicFont: 'IBM Plex Sans Arabic',
    motion: 'soft',
    caption: 'word',
};
function useSnapshot(load) {
    const [snapshot, setSnapshot] = useState();
    const [error, setError] = useState(false);
    const [loading, setLoading] = useState(true);
    const refresh = async () => {
        if (load === undefined) {
            setError(true);
            setLoading(false);
            return;
        }
        try {
            setSnapshot(await load());
            setError(false);
        }
        catch {
            setError(true);
        }
        finally {
            setLoading(false);
        }
    };
    useEffect(() => {
        void refresh();
        // The section is mounted once per settings visit; the host is polled by
        // explicit actions, so one read is enough to paint it.
    }, []);
    return { snapshot, error, loading, refresh };
}
function ProviderMark({ backend }) {
    return backend === 'claude-code'
        ? _jsx("span", { className: styles.providerIcon, children: "C" })
        : _jsx("span", { className: `${styles.providerIcon} ${styles.providerIconCodex}`, children: "G" });
}
/**
 * AI-connection page: one card per backend, a three-step explanation, and the
 * provider's own sign-in. Replaces the former Models page.
 * @param props - slot inject face.
 * @returns the AI section.
 */
export function AiSection({ t = key => key, load, install, signIn, test, saveApiKey, testApiKey, deleteApiKey, apiKeyStatus, loadModels, selectModel, }) {
    const { snapshot, error, loading, refresh } = useSnapshot(load);
    const [busy, setBusy] = useState();
    const [messages, setMessages] = useState({});
    const act = async (backend, action) => {
        const key = `${backend}:${action}`;
        setBusy(key);
        setMessages(previous => ({ ...previous, [backend]: '' }));
        try {
            const runner = action === 'install' ? install : action === 'signIn' ? signIn : test;
            if (runner === undefined)
                throw new Error('Motif connection service is unavailable');
            const result = await runner(backend);
            setMessages(previous => ({ ...previous, [backend]: result.message }));
            await refresh();
        }
        catch (reason) {
            setMessages(previous => ({ ...previous, [backend]: reason instanceof Error ? reason.message : String(reason) }));
        }
        finally {
            setBusy(undefined);
        }
    };
    const activity = snapshot?.activity ?? [];
    const running = activity.find(entry => entry.state === 'running');
    const latest = activity[0];
    const labelOf = (backend) => snapshot?.connections.find(connection => connection.backend === backend)?.label ?? backend;
    return (_jsx("div", { className: styles.root, children: _jsxs("div", { className: styles.aiLayout, children: [_jsxs("div", { children: [_jsxs("div", { className: styles.headerCopy, children: [_jsx("h1", { children: t('ai.title') }), _jsx("p", { children: t('ai.intro') })] }), _jsx("ol", { className: styles.steps, children: [
                                ['ai.step1', 'ai.step1.body'],
                                ['ai.step2', 'ai.step2.body'],
                                ['ai.step3', 'ai.step3.body'],
                            ].map(([title, body], index) => (_jsxs("li", { className: styles.step, children: [_jsx("span", { className: styles.stepNumber, children: index + 1 }), _jsxs("div", { children: [_jsx("strong", { children: t(title) }), _jsx("span", { children: t(body) })] })] }, title))) }), _jsx("div", { className: styles.warning, children: t('ai.experimental') })] }), _jsxs("div", { children: [loading && _jsx("div", { className: styles.empty, children: t('ai.step1.body') }), error && _jsx("div", { className: styles.empty, children: t('ai.noneActive') }), _jsx("div", { className: styles.cards, children: (snapshot?.connections ?? []).map((connection) => {
                                const cardBusy = busy?.startsWith(connection.backend) === true;
                                const cardActivity = activity.find(entry => entry.backend === connection.backend);
                                const pill = connection.signedIn === 'yes'
                                    ? { label: t('ai.connected'), className: styles.pillConnected }
                                    : connection.signedIn === 'no'
                                        ? { label: t('ai.notSignedIn'), className: styles.pillBad }
                                        : connection.installed
                                            ? { label: t('ai.unknown'), className: styles.pillNeutral }
                                            : { label: t('ai.notInstalled'), className: styles.pillNeutral };
                                return (_jsxs("article", { className: styles.connectionCard, children: [_jsx(ProviderMark, { backend: connection.backend }), _jsxs("div", { className: styles.connectionBody, children: [_jsx("h3", { children: connection.label }), _jsx("p", { children: t(connection.backend === 'claude-code' ? 'ai.claude.description' : 'ai.codex.description') }), _jsx("p", { className: styles.connectionDetail, children: connection.detail }), messages[connection.backend] !== undefined && messages[connection.backend] !== '' && (_jsx("p", { className: styles.connectionDetail, children: messages[connection.backend] }))] }), _jsx("span", { className: `${styles.pill} ${pill.className}`, children: pill.label }), cardActivity?.state === 'running' && (_jsx("span", { className: `${styles.pill} ${styles.pillRunning}`, children: t('ai.pillRunning') })), cardActivity !== undefined && cardActivity.state !== 'running' && (_jsx("span", { className: `${styles.pill} ${styles.pillNeutral}`, children: t('ai.pillSelected', { model: cardActivity.model }) })), _jsxs("div", { className: styles.connectionFoot, children: [!connection.installed && (_jsx("button", { type: "button", className: styles.primary, disabled: cardBusy, onClick: () => { void act(connection.backend, 'install'); }, children: cardBusy ? t('ai.working') : t('ai.install') })), connection.installed && connection.signedIn !== 'yes' && (_jsx("button", { type: "button", className: styles.primary, disabled: cardBusy, onClick: () => { void act(connection.backend, 'signIn'); }, children: cardBusy ? t('ai.working') : t('ai.signIn') })), connection.installed && (_jsx("button", { type: "button", className: styles.secondary, disabled: cardBusy, onClick: () => { void act(connection.backend, 'test'); }, children: busy === `${connection.backend}:test` ? t('ai.testing') : t('ai.test') }))] })] }, connection.backend));
                            }) }), _jsxs("div", { className: styles.apiCard, style: { marginTop: 14 }, children: [_jsx("strong", { children: t('ai.model.title') }), _jsx("p", { style: { color: '#94918c', fontSize: 13, margin: '6px 0 0' }, children: t('ai.model.body') }), _jsx(ModelCard, { t: t, loadModels: loadModels, selectModel: selectModel })] }), _jsxs("div", { className: styles.apiCard, style: { marginTop: 14 }, children: [_jsx("strong", { children: t('ai.noSubscription') }), _jsx("p", { style: { color: '#94918c', fontSize: 13, margin: '6px 0 0' }, children: t('ai.apiKeyBody') }), _jsx(ApiKeyCard, { t: t, saveApiKey: saveApiKey, testApiKey: testApiKey, deleteApiKey: deleteApiKey, apiKeyStatus: apiKeyStatus })] }), _jsxs("div", { className: styles.aiFooter, style: { marginTop: 18 }, children: [_jsx("span", { className: styles.active, children: running !== undefined
                                        ? _jsx(_Fragment, { children: t('ai.running', { name: labelOf(running.backend) }) })
                                        : latest !== undefined
                                            ? _jsxs(_Fragment, { children: [t('ai.active'), ": ", _jsx("strong", { children: labelOf(latest.backend) }), " \u00B7 ", latest.model] })
                                            : t('ai.noneActive') }), _jsx("button", { type: "button", className: styles.secondary, onClick: () => { void refresh(); }, children: t('ai.step1') })] })] })] }) }));
}
/** Stable option value for one provider/model pair. */
function modelKey(option) {
    return `${option.provider}::${option.id}`;
}
/**
 * The model card: pick which relay model answers Edit Requests. The choice is
 * the default new Sessions start with; a Session's own model menu can still
 * override it for that Session.
 */
export function ModelCard({ t, loadModels, selectModel }) {
    const supported = loadModels !== undefined && selectModel !== undefined;
    const [catalog, setCatalog] = useState();
    const [choice, setChoice] = useState('');
    const [busy, setBusy] = useState(false);
    const [result, setResult] = useState();
    useEffect(() => {
        if (loadModels === undefined)
            return;
        let live = true;
        loadModels().then((next) => {
            if (!live)
                return;
            setCatalog(next);
            const selected = next.options.find(option => option.provider === next.current.provider && option.id === next.current.model);
            setChoice(selected === undefined ? '' : modelKey(selected));
        }, (reason) => {
            if (!live)
                return;
            setCatalog(undefined);
            setResult({ ok: false, text: errorText(reason, t('ai.model.failed')) });
        });
        return () => { live = false; };
    }, [loadModels]);
    if (!supported) {
        return _jsx("p", { className: styles.apiNote, children: t('ai.model.unavailable') });
    }
    const currentKey = catalog === undefined ? '' : `${catalog.current.provider}::${catalog.current.model}`;
    const dirty = catalog !== undefined && choice !== '' && choice !== currentKey;
    const apply = async () => {
        if (selectModel === undefined || catalog === undefined)
            return;
        const option = catalog.options.find(candidate => modelKey(candidate) === choice);
        if (option === undefined)
            return;
        setBusy(true);
        setResult(undefined);
        try {
            await selectModel(option.provider, option.id);
            setCatalog({ current: { provider: option.provider, model: option.id }, options: catalog.options });
            setResult({ ok: true, text: t('ai.model.saved', { name: `${option.providerLabel} · ${option.name}` }) });
        }
        catch (reason) {
            setResult({ ok: false, text: errorText(reason, t('ai.model.failed')) });
        }
        finally {
            setBusy(false);
        }
    };
    return (_jsxs("div", { className: styles.apiKeyCard, children: [_jsxs("div", { className: styles.field, children: [_jsx("label", { htmlFor: "motif-model-choice", children: t('ai.model.label') }), _jsxs("select", { id: "motif-model-choice", value: choice, disabled: busy || catalog === undefined, onChange: (event) => { setChoice(event.target.value); setResult(undefined); }, children: [choice === '' && _jsx("option", { value: "", disabled: true, children: t('ai.model.placeholder') }), (catalog?.options ?? []).map(option => (_jsxs("option", { value: modelKey(option), children: [option.providerLabel, " \u00B7 ", option.name] }, modelKey(option))))] })] }), _jsx("div", { children: _jsx("button", { type: "button", className: styles.primary, disabled: busy || !dirty, onClick: () => { void apply(); }, children: busy ? t('ai.working') : t('ai.model.apply') }) }), result !== undefined && (_jsx("p", { className: styles.apiNote, role: result.ok ? 'status' : 'alert', children: result.text }))] }));
}
/** Display message from one thrown value. */
function errorText(reason, fallback) {
    return reason instanceof Error ? reason.message : fallback;
}
/**
 * The no-subscription card: validate, store, and verify one provider API key,
 * and manage the stored key. The key value never leaves this card except to
 * the Host save/test Remotes.
 */
export function ApiKeyCard({ t, saveApiKey, testApiKey, deleteApiKey, apiKeyStatus }) {
    const supported = saveApiKey !== undefined && testApiKey !== undefined && deleteApiKey !== undefined && apiKeyStatus !== undefined;
    const [provider, setProvider] = useState('anthropic');
    const [draft, setDraft] = useState('');
    const [status, setStatus] = useState();
    const [busy, setBusy] = useState();
    const [result, setResult] = useState();
    useEffect(() => {
        if (apiKeyStatus === undefined)
            return;
        let live = true;
        apiKeyStatus(provider).then((next) => { if (live)
            setStatus(next); }, () => { if (live)
            setStatus(undefined); });
        return () => { live = false; };
    }, [apiKeyStatus, provider]);
    const choose = (next) => {
        setProvider(next);
        setDraft('');
        setResult(undefined);
    };
    const save = async () => {
        if (saveApiKey === undefined)
            return;
        setBusy('save');
        setResult(undefined);
        try {
            const outcome = await saveApiKey({ provider, apiKey: draft });
            setDraft('');
            setStatus(outcome.status);
            setResult(outcome.test.ok
                ? { ok: true, text: t('ai.apiKey.saved') }
                : { ok: false, text: t('ai.apiKey.savedUnverified', { detail: outcome.test.detail }) });
        }
        catch (reason) {
            setResult({ ok: false, text: errorText(reason, t('ai.apiKey.failed')) });
        }
        finally {
            setBusy(undefined);
        }
    };
    const retest = async () => {
        if (testApiKey === undefined)
            return;
        setBusy('test');
        setResult(undefined);
        try {
            const outcome = await testApiKey({ provider });
            setResult(outcome.ok
                ? { ok: true, text: outcome.detail }
                : { ok: false, text: t('ai.apiKey.testFailed', { detail: outcome.detail }) });
        }
        catch (reason) {
            setResult({ ok: false, text: errorText(reason, t('ai.apiKey.failed')) });
        }
        finally {
            setBusy(undefined);
        }
    };
    const remove = async () => {
        if (deleteApiKey === undefined || apiKeyStatus === undefined)
            return;
        setBusy('remove');
        setResult(undefined);
        try {
            await deleteApiKey(provider);
            setStatus(await apiKeyStatus(provider));
            setResult({ ok: true, text: t('ai.apiKey.removed') });
        }
        catch (reason) {
            setResult({ ok: false, text: errorText(reason, t('ai.apiKey.failed')) });
        }
        finally {
            setBusy(undefined);
        }
    };
    if (!supported) {
        return _jsx("p", { className: styles.apiNote, children: t('ai.apiKey.unavailable') });
    }
    return (_jsxs("div", { className: styles.apiKeyCard, children: [_jsxs("div", { className: styles.segmented, role: "group", "aria-label": t('ai.apiKey.provider'), children: [_jsx("button", { type: "button", "aria-pressed": provider === 'anthropic', disabled: busy !== undefined, onClick: () => { choose('anthropic'); }, children: t('ai.apiKey.provider.anthropic') }), _jsx("button", { type: "button", "aria-pressed": provider === 'openai', disabled: busy !== undefined, onClick: () => { choose('openai'); }, children: t('ai.apiKey.provider.openai') })] }), status?.configured === true && (_jsxs("div", { className: styles.apiStored, children: [_jsx("span", { children: t('ai.apiKey.configured', { masked: status.masked ?? '' }) }), _jsx("button", { type: "button", className: styles.ghost, disabled: busy !== undefined, onClick: () => { void retest(); }, children: busy === 'test' ? t('ai.apiKey.testing') : t('ai.apiKey.retest') }), _jsx("button", { type: "button", className: styles.ghost, disabled: busy !== undefined, onClick: () => { void remove(); }, children: busy === 'remove' ? t('ai.working') : t('ai.apiKey.remove') })] })), _jsxs("div", { className: styles.apiRow, children: [_jsx("input", { type: "password", value: draft, placeholder: t('ai.apiKeyPlaceholder'), "aria-label": t('ai.apiKeyPlaceholder'), disabled: busy !== undefined, onChange: (event) => { setDraft(event.target.value); } }), _jsx("button", { type: "button", className: styles.secondary, disabled: busy !== undefined || draft.trim() === '', onClick: () => { void save(); }, children: busy === 'save' ? t('ai.apiKey.saving') : t('ai.saveAndTest') })] }), result !== undefined && (_jsx("p", { className: result.ok ? styles.apiResultOk : styles.apiResultError, role: result.ok ? 'status' : 'alert', children: result.text }))] }));
}
function BrandArt({ brand }) {
    const { identity } = brand;
    return (_jsxs("div", { className: styles.brandArt, style: {
            background: `linear-gradient(140deg, ${identity.primary} 0%, ${identity.dark} 100%)`,
            fontFamily: `'${identity.latinFont}', sans-serif`,
        }, children: [_jsx("span", { className: styles.brandArtTitle, style: { background: identity.accent, color: identity.dark }, children: brand.name.split(' ')[0] ?? brand.name }), _jsxs("span", { className: styles.brandArtTag, style: { background: identity.primary, color: '#fff' }, children: ["[NAME] \u00B7 ", brand.name] }), _jsx("span", { className: styles.brandArtArabic, style: { color: identity.accent, fontFamily: `'${identity.arabicFont}', sans-serif` }, children: brand.name })] }));
}
/**
 * Brands page: saved identity cards, the New Brand entry, and the three start
 * paths the product offers.
 * @param props - slot inject face.
 * @returns the Brands section.
 */
export function BrandsSection({ t = key => key, load, createBrand, openBrand, analyzeWebsite, loadTimeline, sendEditRequest }) {
    const { snapshot, error, loading, refresh } = useSnapshot(load);
    const [creating, setCreating] = useState(false);
    const [prefill, setPrefill] = useState();
    const [websiteFlow, setWebsiteFlow] = useState(false);
    const [editing, setEditing] = useState();
    const [query, setQuery] = useState('');
    const brands = snapshot?.brands ?? [];
    const problems = snapshot?.brandProblems ?? [];
    const visible = useMemo(() => brands.filter(brand => brand.name.toLowerCase().includes(query.trim().toLowerCase())), [brands, query]);
    if (creating) {
        // Creation cards are only clickable with a Host injection; a missing one is a wiring bug, not user input.
        if (createBrand === undefined)
            throw new Error('MOTIF: Brand creation requested without a Host createBrand injection');
        const create = createBrand;
        return (_jsx(NewBrand, { t: t, initial: prefill, onCancel: () => { setCreating(false); setPrefill(undefined); }, onCreated: async (request) => {
                const result = await create(request);
                await refresh();
                setCreating(false);
                setPrefill(undefined);
                openBrand?.(result.workspaceId);
            } }));
    }
    return (_jsxs("div", { className: styles.root, children: [_jsxs("div", { className: styles.header, children: [_jsxs("div", { className: styles.headerCopy, children: [_jsx("h1", { children: t('brands.title') }), _jsx("p", { children: t('brands.intro') })] }), _jsxs("div", { className: styles.searchRow, children: [_jsx("input", { value: query, placeholder: t('brands.search'), "aria-label": t('brands.search'), onChange: (event) => { setQuery(event.target.value); } }), _jsxs("button", { type: "button", className: styles.primary, onClick: () => { setCreating(true); }, children: ["+ ", t('brands.new')] })] })] }), loading && _jsx("div", { className: styles.empty, children: t('brands.loading') }), error && _jsx("div", { className: styles.empty, children: t('brands.failed') }), !loading && !error && problems.length > 0 && (_jsxs("div", { className: styles.problems, role: "alert", children: [_jsx("div", { className: styles.problemsTitle, children: t('brands.problems.title') }), problems.map(problem => (_jsxs("div", { className: styles.problemRow, children: [_jsx("span", { children: problem.kind === 'corrupt'
                                    ? t('brands.problems.corrupt', { path: problem.path })
                                    : t('brands.problems.unreadable', { path: problem.path }) }), _jsx("button", { type: "button", className: styles.secondary, onClick: () => { void refresh(); }, children: t('brands.problems.reload') })] }, problem.path)))] })), !loading && !error && visible.length > 0 && (_jsx("div", { className: styles.grid, children: visible.map(brand => (_jsxs("article", { className: styles.brandCard, children: [_jsx(BrandArt, { brand: brand }), _jsxs("div", { className: styles.brandBody, children: [_jsxs("div", { children: [_jsx("div", { className: styles.brandName, children: brand.name }), _jsx("div", { className: styles.brandMeta, children: t('brands.videos', { count: brand.videoCount }) })] }), _jsx("div", { className: styles.cardActions, children: _jsx("button", { type: "button", className: styles.secondary, disabled: brand.workspaceId === undefined, onClick: () => {
                                            setEditing(brand);
                                            if (brand.workspaceId !== undefined)
                                                openBrand?.(brand.workspaceId);
                                        }, children: t('brands.open') }) })] })] }, brand.id))) })), !loading && !error && visible.length === 0 && _jsx("div", { className: styles.empty, children: t('brands.empty') }), _jsxs("div", { children: [_jsx("h2", { className: styles.sectionTitle, style: { marginBottom: 12 }, children: t('brands.start') }), _jsxs("div", { className: styles.startGrid, children: [_jsxs("button", { type: "button", className: styles.startCard, onClick: () => { setPrefill(undefined); setCreating(true); }, children: [_jsx("strong", { children: t('brands.manually') }), _jsx("span", { children: t('brands.manually.body') })] }), _jsxs("button", { type: "button", className: styles.startCard, disabled: analyzeWebsite === undefined, title: analyzeWebsite === undefined ? t('brands.fromWebsite.unavailable') : undefined, onClick: () => { setWebsiteFlow(open => !open); }, children: [_jsx("strong", { children: t('brands.fromWebsite') }), _jsx("span", { children: t('brands.fromWebsite.body') })] }), _jsxs("button", { type: "button", className: styles.startCard, disabled: true, children: [_jsx("strong", { children: t('brands.fromVideo') }), _jsx("span", { children: t('brands.fromVideo.unavailable') })] })] }), websiteFlow && analyzeWebsite !== undefined && (_jsx(WebsiteStart, { t: t, analyzeWebsite: analyzeWebsite, onCancel: () => { setWebsiteFlow(false); }, onAnalyzed: (suggestion) => {
                            setWebsiteFlow(false);
                            setPrefill({
                                ...suggestion.name === undefined ? {} : { name: suggestion.name },
                                identity: suggestion.identity,
                                source: suggestion.source,
                            });
                            setCreating(true);
                        } }))] }), editing !== undefined && _jsx(BrandEditor, { brand: editing, t: t, onClose: () => { setEditing(undefined); }, loadTimeline: loadTimeline, sendEditRequest: sendEditRequest })] }));
}
function Field({ label, children }) {
    return _jsxs("div", { className: styles.field, children: [_jsx("label", { children: label }), children] });
}
function Segmented({ value, options, onChange }) {
    return (_jsx("div", { className: styles.segmented, children: options.map(option => (_jsx("button", { type: "button", "aria-pressed": value === option.value, onClick: () => { onChange(option.value); }, children: option.label }, option.value))) }));
}
function NewBrand({ t, initial, onCancel, onCreated }) {
    const [name, setName] = useState(initial?.name ?? '');
    const [identity, setIdentity] = useState(initial?.identity ?? FALLBACK_IDENTITY);
    const [logo, setLogo] = useState();
    const [logoName, setLogoName] = useState();
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState();
    const set = (key, value) => {
        setIdentity(previous => ({ ...previous, [key]: value }));
    };
    const [uploading, setUploading] = useState(false);
    const uploadSequence = useRef(0);
    const upload = (event) => {
        const file = event.target.files?.[0];
        const sequence = ++uploadSequence.current;
        setUploading(false);
        event.target.value = '';
        setError(undefined);
        if (!file)
            return;
        // Reject before reading the file into memory.
        if (file.size === 0 || file.size > MAX_LOGO_BYTES) {
            setError('Logo must be between 1 byte and 2 MiB');
            return;
        }
        if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
            setError('Choose a PNG, JPEG, or WebP logo. SVG is not supported');
            return;
        }
        setUploading(true);
        const reader = new FileReader();
        reader.onload = () => {
            if (sequence !== uploadSequence.current)
                return;
            try {
                const bytes = new Uint8Array(reader.result);
                validateLogoBytes(bytes, file.type);
                let binary = '';
                for (const byte of bytes)
                    binary += String.fromCharCode(byte);
                setLogo(`data:${file.type};base64,${btoa(binary)}`);
                setLogoName(file.name);
            }
            catch (reason) {
                setError(reason instanceof Error ? reason.message : 'Could not read logo');
            }
            finally {
                setUploading(false);
            }
        };
        reader.onerror = () => {
            if (sequence === uploadSequence.current) {
                setError('Could not read logo');
                setUploading(false);
            }
        };
        reader.readAsArrayBuffer(file);
    };
    const save = async () => {
        setError(undefined);
        if (name.trim() === '') {
            setError(t('brand.form.required'));
            return;
        }
        setSaving(true);
        try {
            await onCreated({ name: name.trim(), identity, ...logo === undefined ? {} : { logo } });
        }
        catch (reason) {
            setError(reason instanceof Error ? reason.message : t('brand.form.failed'));
        }
        finally {
            setSaving(false);
        }
    };
    return (_jsxs("div", { className: styles.root, children: [_jsxs("button", { type: "button", className: styles.ghost, style: { alignSelf: 'flex-start' }, onClick: onCancel, children: ["\u2190 ", t('brand.form.back')] }), _jsx("div", { className: styles.headerCopy, children: _jsx("h1", { children: t('brand.form.title') }) }), _jsxs("div", { className: styles.form, children: [_jsxs("div", { children: [initial !== undefined
                                ? _jsx("div", { className: styles.review, children: t('brands.flow.website.prefilled', { source: initial.source }) })
                                : _jsx("div", { className: styles.review, children: t('brand.form.review') }), _jsxs("div", { className: styles.panel, children: [_jsx("div", { style: { display: 'grid', gridTemplateColumns: '1fr', gap: 12 }, children: _jsx(Field, { label: t('brand.form.name'), children: _jsx("input", { value: name, placeholder: t('brand.form.namePlaceholder'), onChange: (event) => { setName(event.target.value); }, autoFocus: true }) }) }), _jsxs("div", { className: styles.logoRow, style: { marginBottom: 16 }, children: [_jsx("div", { className: styles.logoPreview, children: logo === undefined ? (name.trim().charAt(0).toUpperCase() || 'M') : _jsx("img", { src: logo, alt: "" }) }), _jsxs("div", { style: { flex: 1 }, children: [_jsx("div", { style: { fontWeight: 600 }, children: t('brand.form.logo') }), _jsx("div", { style: { color: '#8f8c87', fontSize: 12 }, children: logoName ?? t('brand.form.logoBody') })] }), _jsxs("label", { className: styles.secondary, style: { cursor: 'pointer' }, children: [logo === undefined ? t('brand.form.upload') : t('brand.form.replace'), _jsx("input", { type: "file", accept: "image/png,image/jpeg,image/webp", "aria-label": t('brand.form.logo'), disabled: uploading, style: { display: 'none' }, onChange: upload })] })] }), _jsx("h2", { children: t('brand.form.colors') }), _jsx("div", { className: styles.colorGrid, children: [
                                            ['primary', 'brand.form.primary'],
                                            ['accent', 'brand.form.accent'],
                                            ['light', 'brand.form.light'],
                                            ['dark', 'brand.form.dark'],
                                        ].map(([key, label]) => (_jsxs(Field, { label: t(label), children: [_jsx("input", { type: "color", value: identity[key], onChange: (event) => { set(key, event.target.value.toUpperCase()); } }), _jsx("code", { children: identity[key] })] }, key))) }), _jsx("h2", { style: { marginTop: 18 }, children: t('brand.form.fonts') }), _jsxs("div", { style: { display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }, children: [_jsx(Field, { label: t('brand.form.latinFont'), children: _jsx("input", { value: identity.latinFont, onChange: (event) => { set('latinFont', event.target.value); } }) }), _jsx(Field, { label: t('brand.form.arabicFont'), children: _jsx("input", { value: identity.arabicFont, onChange: (event) => { set('arabicFont', event.target.value); } }) })] }), _jsx(Field, { label: t('brand.form.motion'), children: _jsx(Segmented, { value: identity.motion, options: [
                                                { value: 'soft', label: t('brand.form.motionSoft') },
                                                { value: 'snap', label: t('brand.form.motionSnap') },
                                                { value: 'fade', label: t('brand.form.motionFade') },
                                            ], onChange: (value) => { set('motion', value); } }) }), _jsx(Field, { label: t('brand.form.caption'), children: _jsx(Segmented, { value: identity.caption, options: [
                                                { value: 'word', label: t('brand.form.captionWord') },
                                                { value: 'plain', label: t('brand.form.captionPlain') },
                                                { value: 'boxed', label: t('brand.form.captionBoxed') },
                                            ], onChange: (value) => { set('caption', value); } }) })] })] }), _jsxs("div", { className: styles.preview, children: [_jsx("h2", { children: t('brand.form.preview') }), _jsxs("div", { className: styles.previewFrame, style: {
                                    background: `radial-gradient(120% 120% at 20% 0%, ${identity.primary} 0%, ${identity.dark} 72%)`,
                                    fontFamily: `'${identity.latinFont}', sans-serif`,
                                }, children: [_jsx("span", { className: styles.previewTitle, style: { background: identity.accent, color: identity.dark }, children: t('brand.form.titleSample') }), _jsxs("div", { children: [_jsxs("div", { className: styles.previewLower, style: { background: identity.primary }, children: [_jsx("strong", { children: "[NAME]" }), name.trim() || 'Nakheel Café'] }), _jsxs("div", { className: styles.previewCaption, style: {
                                                    background: identity.light,
                                                    color: identity.dark,
                                                    padding: '10px 8px',
                                                    borderRadius: 4,
                                                    marginTop: 10,
                                                    direction: 'rtl',
                                                    fontFamily: `'${identity.arabicFont}', sans-serif`,
                                                }, children: [_jsx("span", { children: t('brand.form.captionArabic') }), _jsx("small", { children: t('brand.form.captionSample') })] })] })] }), _jsxs("div", { className: styles.brandMeta, children: [identity.latinFont, " \u00B7 ", identity.arabicFont, " \u00B7 ", identity.motion, " \u00B7 ", identity.caption] })] }), error !== undefined && _jsx("div", { className: `${styles.error} ${styles.formFooter}`, children: error }), _jsxs("div", { className: styles.formFooter, children: [_jsx("button", { type: "button", className: styles.secondary, onClick: onCancel, disabled: saving || uploading, children: t('brand.form.cancel') }), _jsx("button", { type: "button", className: styles.primary, onClick: () => { void save(); }, disabled: saving || uploading, children: saving ? t('brand.form.saving') : t('brand.form.save') })] })] })] }));
}
/**
 * First-run step for the connection check: the product asks once, shows what
 * it found, and hands the install/sign-in work to the AI settings page.
 * @param props - injected Motif face plus the shell's completion callbacks.
 * @returns a modal welcome card that never blocks the app after dismissal.
 */
export function MotifOnboarding({ t = key => key, load, complete, openSection }) {
    const { snapshot } = useSnapshot(load);
    const connections = snapshot?.connections ?? [];
    const ready = connections.filter(connection => connection.signedIn === 'yes').length;
    const total = connections.length === 0 ? 2 : connections.length;
    const finish = () => { complete?.(); };
    return (_jsx("div", { className: styles.gate, role: "dialog", "aria-modal": "true", "aria-label": t('onboarding.title'), children: _jsxs("div", { className: styles.gateCard, children: [_jsx("div", { className: styles.gateMark, "aria-hidden": "true", children: "M" }), _jsx("h2", { className: styles.gateTitle, children: t('onboarding.title') }), _jsx("p", { className: styles.gateBody, children: t('onboarding.body') }), _jsxs("ol", { className: styles.gateSteps, children: [_jsxs("li", { children: [_jsx("span", { children: "1" }), t('onboarding.step1')] }), _jsxs("li", { children: [_jsx("span", { children: "2" }), t('onboarding.step2')] }), _jsxs("li", { children: [_jsx("span", { children: "3" }), t('onboarding.step3')] })] }), _jsx("p", { className: styles.gateStatus, children: t('onboarding.ready', { ready, total }) }), _jsxs("div", { className: styles.gateActions, children: [_jsx("button", { type: "button", className: styles.ghost, onClick: finish, children: t('onboarding.later') }), _jsx("button", { type: "button", className: styles.primary, onClick: () => { openSection?.('motif-ai'); finish(); }, children: t('onboarding.setup') })] })] }) }));
}
/** Format one byte count for the timeline list. */
function formatBytes(bytes) {
    if (bytes < 1024)
        return `${bytes} B`;
    if (bytes < 1024 * 1024)
        return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
const REQUEST_STATE_COPY = {
    sending: 'editor.state.sending',
    sent: 'editor.state.sent',
    failed: 'editor.state.failed',
    cancelled: 'editor.state.cancelled',
};
/**
 * Brand editor: the composer submits Edit Requests to the Brand's real
 * workspace Session (the session/relay flow), and the timeline lists the
 * Brand folder's real timeline files. Controls without a real flow behind
 * them, such as Export, stay disabled with an explanation instead of
 * pretending to work.
 * @param props - the Brand, the injected services, and the close handler.
 * @returns the editor dialog.
 */
export function WebsiteStart({ t, analyzeWebsite, onCancel, onAnalyzed }) {
    const [url, setUrl] = useState('');
    const [analyzing, setAnalyzing] = useState(false);
    const [error, setError] = useState();
    const abortRef = useRef();
    const analyze = async () => {
        const trimmed = url.trim();
        setError(undefined);
        if (!/^https?:\/\/.+/i.test(trimmed)) {
            setError(t('brands.flow.website.invalid'));
            return;
        }
        const controller = new AbortController();
        abortRef.current = controller;
        setAnalyzing(true);
        try {
            const suggestion = await analyzeWebsite(trimmed, controller.signal);
            if (!controller.signal.aborted) {
                onAnalyzed(suggestion);
            }
        }
        catch (reason) {
            if (!controller.signal.aborted) {
                setError(reason instanceof Error ? reason.message : t('brands.flow.website.failed'));
            }
        }
        finally {
            setAnalyzing(false);
            abortRef.current = undefined;
        }
    };
    const cancel = () => {
        abortRef.current?.abort();
        onCancel();
    };
    return (_jsxs("form", { className: styles.websiteFlow, onSubmit: (event) => { event.preventDefault(); void analyze(); }, children: [_jsxs("label", { className: styles.websiteFlowLabel, children: [t('brands.flow.website.label'), _jsx("input", { value: url, placeholder: t('brand.form.websitePlaceholder'), "aria-label": t('brands.flow.website.label'), disabled: analyzing, onChange: (event) => { setUrl(event.target.value); } })] }), analyzing
                ? _jsx("button", { type: "button", className: styles.secondary, onClick: cancel, children: t('brands.flow.website.cancel') })
                : _jsx("button", { type: "submit", className: styles.primary, children: t('brands.flow.website.action') }), analyzing && _jsx("span", { className: styles.websiteFlowStatus, children: t('brands.flow.website.analyzing') }), error !== undefined && _jsx("p", { className: styles.websiteFlowError, role: "alert", children: error })] }));
}
export function BrandEditor({ brand, t = key => key, onClose, loadTimeline, sendEditRequest }) {
    const { identity } = brand;
    const dialogRef = useRef(null);
    useEffect(() => {
        const previous = document.activeElement instanceof HTMLElement ? document.activeElement : undefined;
        dialogRef.current?.focus();
        return () => { if (previous?.isConnected)
            previous.focus(); };
    }, []);
    useEffect(() => {
        const onKeyDown = (event) => {
            if (event.key === 'Escape') {
                event.preventDefault();
                onClose();
                return;
            }
            if (event.key !== 'Tab')
                return;
            const dialog = dialogRef.current;
            if (!dialog)
                return;
            const controls = Array.from(dialog.querySelectorAll('button:not(:disabled), input:not(:disabled), textarea:not(:disabled), select:not(:disabled), a[href], [tabindex="0"]'));
            const first = controls[0];
            const last = controls.at(-1);
            if (!first || !last) {
                event.preventDefault();
                dialog.focus();
                return;
            }
            if (event.shiftKey && (document.activeElement === first || document.activeElement === dialog)) {
                event.preventDefault();
                last.focus();
            }
            else if (!event.shiftKey && (document.activeElement === last || document.activeElement === dialog)) {
                event.preventDefault();
                first.focus();
            }
        };
        window.addEventListener('keydown', onKeyDown);
        return () => window.removeEventListener('keydown', onKeyDown);
    }, [onClose]);
    const [draft, setDraft] = useState('');
    const [requests, setRequests] = useState([]);
    const nextRequestId = useRef(1);
    const abortRef = useRef(undefined);
    const [timeline, setTimeline] = useState(undefined);
    const [timelineState, setTimelineState] = useState(loadTimeline === undefined ? 'failed' : 'loading');
    const reloadTimeline = useCallback(async () => {
        if (loadTimeline === undefined) {
            setTimelineState('failed');
            return;
        }
        setTimelineState('loading');
        try {
            setTimeline(await loadTimeline(brand));
            setTimelineState('ready');
        }
        catch {
            setTimelineState('failed');
        }
    }, [brand, loadTimeline]);
    useEffect(() => {
        void reloadTimeline();
    }, [reloadTimeline]);
    const sending = requests.some(request => request.state === 'sending');
    const canSend = sendEditRequest !== undefined && brand.workspaceId !== undefined;
    const submit = async () => {
        const text = draft.trim();
        if (text === '' || sendEditRequest === undefined || !canSend || sending)
            return;
        const controller = new AbortController();
        abortRef.current = controller;
        const id = nextRequestId.current++;
        setRequests(previous => [{ id, text, state: 'sending', detail: '' }, ...previous]);
        setDraft('');
        try {
            const result = await sendEditRequest(brand, text, controller.signal);
            const state = result.ok ? 'sent' : controller.signal.aborted ? 'cancelled' : 'failed';
            setRequests(previous => previous.map(request => request.id === id
                ? { ...request, state, detail: result.message }
                : request));
            if (result.ok)
                await reloadTimeline();
        }
        catch (reason) {
            const detail = reason instanceof Error ? reason.message : String(reason);
            setRequests(previous => previous.map(request => request.id === id
                ? { ...request, state: controller.signal.aborted ? 'cancelled' : 'failed', detail }
                : request));
        }
        finally {
            abortRef.current = undefined;
        }
    };
    return (_jsxs("div", { ref: dialogRef, tabIndex: -1, className: styles.editor, role: "dialog", "aria-modal": "true", "aria-label": brand.name, children: [_jsxs("header", { className: styles.editorBar, children: [_jsxs("button", { type: "button", className: styles.ghost, onClick: onClose, children: ["\u2190 ", t('editor.back')] }), _jsx("div", { className: styles.editorName, children: brand.name }), _jsxs("span", { className: styles.exportGroup, children: [_jsx("button", { type: "button", className: styles.primary, disabled: true, "aria-describedby": "motif-export-note", children: t('editor.export') }), _jsx("span", { className: styles.exportNote, id: "motif-export-note", children: t('editor.exportUnavailable') })] })] }), _jsxs("div", { className: styles.editorBody, children: [_jsxs("aside", { className: styles.editorChat, children: [_jsxs("div", { className: styles.chatHead, children: [_jsx("h3", { children: t('editor.editRequest') }), _jsx("span", { "data-available": canSend, children: canSend ? t('editor.ready') : t('editor.unavailable') })] }), _jsxs("div", { className: styles.requestList, children: [requests.length === 0 && _jsx("p", { className: styles.emptyNote, children: t('editor.noRequests') }), requests.map(request => (_jsxs("div", { className: styles.request, "data-state": request.state, children: [_jsx("div", { className: styles.requestMeta, children: t(REQUEST_STATE_COPY[request.state]) }), _jsx("p", { children: request.text }), request.detail !== '' && _jsx("p", { className: styles.requestDetail, children: request.detail })] }, request.id)))] }), _jsxs("form", { className: styles.composerRow, onSubmit: (event) => { event.preventDefault(); void submit(); }, children: [_jsx("input", { value: draft, placeholder: t('editor.requestPlaceholder'), "aria-label": t('editor.editRequest'), disabled: !canSend || sending, onChange: (event) => { setDraft(event.target.value); } }), sending
                                        ? _jsx("button", { type: "button", className: styles.secondary, onClick: () => { abortRef.current?.abort(); }, children: t('editor.cancel') })
                                        : _jsx("button", { type: "submit", className: styles.primary, disabled: !canSend || draft.trim() === '', children: t('editor.send') })] }), !canSend && _jsx("p", { className: styles.composerHint, children: t('editor.sendUnavailable') })] }), _jsxs("main", { className: styles.editorStage, children: [_jsx(MediaWorkbench, { brand: brand.id, sendProposal: sendEditRequest ? (prompt, signal) => sendEditRequest(brand, prompt, signal) : undefined }, brand.id), _jsxs("div", { className: styles.previewFrame, style: { background: identity.dark }, children: [brand.logo !== undefined && _jsx("img", { className: styles.previewLogo, src: brand.logo, alt: brand.name }), _jsx("div", { className: styles.previewType, style: { color: identity.light, fontFamily: `'${identity.latinFont}', sans-serif` }, children: brand.name }), _jsx("div", { className: styles.previewBar, style: { background: identity.accent } }), _jsx("div", { className: styles.previewArabic, style: { color: identity.light, fontFamily: `'${identity.arabicFont}', sans-serif` }, children: brand.name })] }), _jsxs("div", { className: styles.inUseCard, children: [_jsxs("div", { children: [_jsx("strong", { children: t('editor.inUse') }), _jsxs("p", { children: [brand.name, " \u00B7 ", identity.latinFont, " / ", identity.arabicFont] })] }), _jsx("div", { className: styles.swatches, children: [identity.primary, identity.accent, identity.light, identity.dark].map(colour => (_jsx("span", { style: { background: colour } }, colour))) })] }), _jsxs("section", { className: styles.timeline, "aria-label": t('editor.timeline'), children: [_jsx("h3", { className: styles.timelineTitle, children: t('editor.timeline') }), timelineState === 'loading' && _jsx("p", { className: styles.emptyNote, children: t('editor.timelineLoading') }), timelineState === 'failed' && _jsx("p", { className: styles.emptyNote, children: t('editor.timelineFailed') }), timelineState === 'ready' && timeline !== undefined && timeline.length === 0 && (_jsx("p", { className: styles.emptyNote, children: t('editor.timelineEmpty') })), timelineState === 'ready' && timeline !== undefined && timeline.length > 0 && (_jsx("ul", { className: styles.timelineList, children: timeline.map(entry => (_jsxs("li", { className: styles.timelineRow, children: [_jsx("span", { className: styles.timelineName, children: entry.name }), _jsxs("span", { className: styles.timelineMeta, children: [formatBytes(entry.bytes), " \u00B7 ", new Date(entry.updatedAt).toLocaleString()] })] }, entry.name))) }))] })] })] })] }));
}
/** Blank-session home: the Brands page replaces the generic chat hero. */
export function MotifHome({ t = key => key, load, createBrand, openBrand }) {
    const { snapshot } = useSnapshot(load);
    const activity = snapshot?.activity ?? [];
    const running = activity.find(entry => entry.state === 'running');
    const latest = activity[0];
    return (_jsxs("div", { className: styles.home, children: [_jsx(BrandsSection, { t: t, load: load, createBrand: createBrand, openBrand: openBrand }), _jsxs("div", { className: styles.homeStatus, children: [_jsx("span", {}), running !== undefined
                        ? t('editor.aiRunning', { name: running.model })
                        : latest !== undefined
                            ? t('editor.aiActive', { name: latest.model })
                            : t('ai.noneActive')] })] }));
}
/** Frame hoc: keep the conversation body untouched once a Brand is open. */
export function MotifHomeFrame({ hero, children, t, load, createBrand, openBrand, developerMode }) {
    const developer = useDeveloperMode(developerMode);
    if (!hero || developer)
        return _jsx(_Fragment, { children: children });
    return _jsx(MotifHome, { t: t, load: load, createBrand: createBrand, openBrand: openBrand });
}
//# sourceMappingURL=MotifSection.js.map