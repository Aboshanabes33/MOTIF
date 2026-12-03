import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { MediaProposalControls } from "./MediaProposalControls.js";
import { MediaRenderControls } from "./MediaRenderControls.js";
import { useEffect, useRef, useState } from 'react';
import styles from './MotifSection.module.css';
/** Pure review validation mirrors the Host's restricted media-plan contract. */
export function reviewMediaPlan(source, duration, clips) {
    if (!/^assets\/[^/\\\x00-\x1f]+\.(mp4|mov|webm|mkv|m4v)$/i.test(source))
        throw new Error('Select a supported local video first.');
    if (!Number.isFinite(duration) || duration <= 0 || duration > 7200)
        throw new Error('Source must be no longer than two hours.');
    if (clips.length < 1 || clips.length > 20)
        throw new Error('Choose 1 to 20 clips.');
    let total = 0;
    for (const clip of clips) {
        if (!Number.isFinite(clip.start) || !Number.isFinite(clip.end) || clip.start < 0 || clip.end <= clip.start || clip.end > duration)
            throw new Error('Every clip must stay inside the source duration.');
        if (clip.title !== undefined && clip.title.length > 160)
            throw new Error('Titles must be at most 160 characters.');
        total += clip.end - clip.start;
    }
    if (total > 600)
        throw new Error('Reviewed output is limited to ten minutes.');
    return { version: 1, source, clips: clips.map(clip => ({ ...clip })) };
}
/** Local-only review surface. Does not upload footage or execute a renderer. */
export function MediaWorkbench({ brand, sendProposal }) {
    const [file, setFile] = useState();
    const [url, setUrl] = useState();
    const [source, setSource] = useState('');
    const [duration, setDuration] = useState(0);
    const [clips, setClips] = useState([]);
    const [reviewed, setReviewed] = useState();
    const [error, setError] = useState('');
    const video = useRef(null);
    useEffect(() => () => { if (url)
        URL.revokeObjectURL(url); }, [url]);
    function update(index, patch) {
        setReviewed(undefined);
        setClips(previous => previous.map((clip, i) => i === index ? { ...clip, ...patch } : clip));
    }
    function download() {
        if (!reviewed)
            return;
        const link = document.createElement('a');
        const object = URL.createObjectURL(new Blob([JSON.stringify(reviewed, null, 2)], { type: 'application/json' }));
        link.href = object;
        link.download = 'motif-reviewed-edit-plan.json';
        link.click();
        setTimeout(() => { URL.revokeObjectURL(object); }, 1000);
    }
    return _jsxs("section", { className: styles.timeline, "aria-label": "Video edit plan", children: [_jsx("h3", { children: "Video edit plan" }), _jsx("p", { children: "Preview a local video, choose cuts and titles, then review the exact plan. Choosing a file and reviewing cuts stays local. Upload only starts from the separate renderer control." }), _jsxs("label", { children: ["Choose local video", _jsx("input", { type: "file", accept: ".mp4,.mov,.webm,.mkv,.m4v", onChange: (event) => {
                            const file = event.target.files?.[0];
                            setFile(undefined);
                            setReviewed(undefined);
                            setError('');
                            setDuration(0);
                            setClips([]);
                            setSource('');
                            setUrl(undefined);
                            if (!file)
                                return;
                            if (file.size > 1024 * 1024 * 1024 || !/\.(mp4|mov|webm|mkv|m4v)$/i.test(file.name) || /[/\\\x00-\x1f]/.test(file.name)) {
                                setError('Choose a supported video no larger than 1 GiB.');
                                return;
                            }
                            setFile(file);
                            setSource(`assets/${file.name}`);
                            setUrl(URL.createObjectURL(file));
                        } })] }), url && _jsxs(_Fragment, { children: [_jsx("video", { ref: video, src: url, controls: true, preload: "metadata", style: { width: '100%', maxHeight: 320 }, onLoadedMetadata: (event) => {
                            const seconds = event.currentTarget.duration;
                            if (!Number.isFinite(seconds) || seconds <= 0 || seconds > 7200) {
                                setError('Source duration is unsupported.');
                                return;
                            }
                            setDuration(seconds);
                            setClips([{ start: 0, end: Math.min(seconds, 30) }]);
                        }, onError: () => { setDuration(0); setReviewed(undefined); setError('This browser cannot preview the selected video. Choose another supported file.'); } }), _jsxs("p", { children: ["Source: ", source, ". Duration: ", duration.toFixed(2), " seconds."] })] }), brand && _jsx(MediaProposalControls, { brand: brand, file: file, send: sendProposal, apply: (proposed) => {
                    try {
                        const plan = reviewMediaPlan(source, duration, proposed);
                        setClips(plan.clips);
                        setReviewed(undefined);
                        setError('');
                    }
                    catch (error) {
                        setError(error instanceof Error ? error.message : 'Invalid proposed cuts');
                    }
                } }, brand), clips.map((clip, index) => _jsxs("fieldset", { style: { margin: '12px 0', display: 'grid', gap: 8 }, children: [_jsxs("legend", { children: ["Clip ", index + 1] }), _jsxs("label", { children: ["Start seconds", _jsx("input", { type: "number", min: "0", max: duration, step: "0.01", value: clip.start, onChange: (event) => { update(index, { start: event.target.valueAsNumber }); } })] }), _jsxs("label", { children: ["End seconds", _jsx("input", { type: "number", min: "0", max: duration, step: "0.01", value: clip.end, onChange: (event) => { update(index, { end: event.target.valueAsNumber }); } })] }), _jsxs("label", { children: ["Title", _jsx("input", { maxLength: 160, value: clip.title ?? '', onChange: (event) => { update(index, { title: event.target.value }); } })] }), _jsx("button", { type: "button", className: styles.secondary, onClick: () => { if (video.current && Number.isFinite(clip.start))
                            video.current.currentTime = Math.max(0, Math.min(duration, clip.start)); }, children: "Preview clip start" }), _jsxs("button", { type: "button", className: styles.ghost, onClick: () => { setReviewed(undefined); setClips(previous => previous.filter((_, i) => i !== index)); }, children: ["Remove clip ", index + 1] })] }, index)), _jsxs("div", { style: { display: 'flex', flexWrap: 'wrap', gap: 8 }, children: [_jsx("button", { type: "button", className: styles.secondary, disabled: !duration || clips.length >= 20, onClick: () => { setReviewed(undefined); setClips(previous => [...previous, { start: 0, end: Math.min(duration, 30) }]); }, children: "Add clip" }), _jsx("button", { type: "button", className: styles.primary, disabled: !duration, onClick: () => { try {
                            setReviewed(reviewMediaPlan(source, duration, clips));
                            setError('');
                        }
                        catch (reason) {
                            setReviewed(undefined);
                            setError(reason instanceof Error ? reason.message : 'Invalid edit plan');
                        } }, children: "Review plan" }), _jsx("button", { type: "button", className: styles.secondary, disabled: !reviewed, onClick: download, children: "Download reviewed plan JSON" })] }), reviewed && _jsxs(_Fragment, { children: [_jsxs("p", { role: "status", children: ["Reviewed ", reviewed.clips.length, " clips, ", reviewed.clips.reduce((sum, clip) => sum + clip.end - clip.start, 0).toFixed(2), " output seconds. Any edit requires another review."] }), _jsx("pre", { style: { whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }, children: JSON.stringify(reviewed, null, 2) })] }), brand && _jsx(MediaRenderControls, { brand: brand, file: file, plan: reviewed }, brand), error && _jsx("p", { role: "alert", children: error }), _jsx("p", { children: "Rendering and MP4 export are unavailable in production. No file is uploaded by the picker alone. The separate renderer remains gated until Session review and full browser/desktop acceptance are verified." })] });
}
//# sourceMappingURL=MediaWorkbench.js.map