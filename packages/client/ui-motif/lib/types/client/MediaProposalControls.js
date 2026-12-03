import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { useEffect, useMemo, useRef, useState } from 'react';
import { mediaClient } from "./media-client.js";
/** Uses the existing Brand Session sender. No alternate provider and no automatic render. */
export function MediaProposalControls({ brand, file, send, apply }) {
    const client = useMemo(() => mediaClient(brand), [brand]);
    const [instruction, setInstruction] = useState(''), [message, setMessage] = useState('');
    const [proposal, setProposal] = useState(), [plan, setPlan] = useState();
    const [available, setAvailable] = useState(false), [busy, setBusy] = useState(false);
    const operation = useRef();
    useEffect(() => {
        const controller = new AbortController();
        void client.readiness(controller.signal).then((value) => {
            if (!controller.signal.aborted)
                setAvailable(value.proposalAvailable === true);
        }).catch(() => { });
        return () => { controller.abort(); operation.current?.abort(); };
    }, [client]);
    useEffect(() => {
        setProposal(undefined);
        setPlan(undefined);
        setMessage('');
        operation.current?.abort();
        return () => { operation.current?.abort(); };
    }, [file]);
    async function request() {
        if (!file || !send || !available || busy)
            return;
        const controller = new AbortController();
        operation.current = controller;
        setBusy(true);
        setPlan(undefined);
        setProposal(undefined);
        try {
            setMessage('Importing source for a Session proposal...');
            const source = await client.import(file, controller.signal);
            controller.signal.throwIfAborted();
            const proposed = await client.proposal(source.id, instruction, controller.signal);
            controller.signal.throwIfAborted();
            const result = await send(proposed.prompt, controller.signal);
            controller.signal.throwIfAborted();
            if (!result.ok)
                throw new Error(result.message || 'Session refused the proposal request.');
            setProposal(proposed.id);
            setMessage('Request admitted to the existing Brand Session. Check for its proposal after the turn finishes.');
        }
        catch (error) {
            if (!controller.signal.aborted)
                setMessage(error instanceof Error ? error.message : 'Proposal request failed.');
        }
        finally {
            setBusy(false);
        }
    }
    async function check() {
        if (!proposal || busy)
            return;
        const controller = new AbortController();
        operation.current = controller;
        setBusy(true);
        try {
            const result = await client.readProposal(proposal, controller.signal);
            controller.signal.throwIfAborted();
            setPlan(result.plan);
            setMessage(result.state === 'ready' ? 'Proposal ready. Inspect its cuts before applying and reviewing.' : 'No valid proposal yet. Check the Brand Session for progress or failure.');
        }
        catch (error) {
            if (!controller.signal.aborted)
                setMessage(error instanceof Error ? error.message : 'Proposal unavailable.');
        }
        finally {
            setBusy(false);
        }
    }
    return _jsxs("section", { "aria-label": "Session video proposal", children: [_jsx("h4", { children: "Ask the selected Brand Session for cuts" }), _jsxs("label", { children: ["Editing instructions", _jsx("textarea", { value: instruction, maxLength: 4000, onChange: (event) => { setInstruction(event.target.value); setPlan(undefined); setProposal(undefined); setMessage(''); }, disabled: busy })] }), _jsx("button", { type: "button", disabled: !available || !send || !file || !instruction.trim() || busy, onClick: () => { void request(); }, children: "Request proposal in existing Session" }), proposal && _jsx("button", { type: "button", disabled: busy, onClick: () => { void check(); }, children: "Check Session proposal" }), message && _jsx("p", { role: "status", children: message }), plan && _jsxs(_Fragment, { children: [_jsx("pre", { style: { whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }, children: JSON.stringify(plan, null, 2) }), _jsx("button", { type: "button", disabled: busy, onClick: () => { apply(plan.clips); setPlan(undefined); setMessage('Cuts applied, not approved. Preview and use Review plan before rendering.'); }, children: "Apply proposed cuts for review" })] }), _jsx("p", { children: "No provider is selected or changed here. A proposal never starts a render. This flow remains disabled until full acceptance." })] });
}
//# sourceMappingURL=MediaProposalControls.js.map