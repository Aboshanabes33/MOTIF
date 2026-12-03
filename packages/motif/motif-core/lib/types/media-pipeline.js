/** Local media job boundary. Plans are data, never shell programs. */
import { mkdir, readFile, realpath, stat, writeFile, rename, open, readdir, rm } from 'node:fs/promises';
import { extname, isAbsolute, join, relative, resolve } from 'node:path';
import { createHash, randomUUID } from 'node:crypto';
import { constants } from 'node:fs';
import { cutCaptions, captionsVtt } from "./media-captions.js";
import { scrubbedParentEnv } from '@deepseek-ai/dsh-subprocess';
/** Reject arbitrary operations and enforce resource budgets before any process starts. */
export function validateEditPlan(value) {
    if (!value || value.version !== 1 || typeof value.source !== 'string' || !value.source || isAbsolute(value.source))
        throw new Error('Source must be a workspace-relative file');
    if (Object.keys(value).some(key => !['version', 'source', 'clips'].includes(key)))
        throw new Error('Unknown edit plan field');
    if (!Array.isArray(value.clips) || value.clips.length < 1 || value.clips.length > 20)
        throw new Error('Choose 1 to 20 clips');
    let duration = 0;
    for (const clip of value.clips) {
        if (!clip || Object.keys(clip).some(key => !['start', 'end', 'title'].includes(key)))
            throw new Error('Unsupported edit operation');
        if (!Number.isFinite(clip.start) || !Number.isFinite(clip.end) || clip.start < 0 || clip.end <= clip.start)
            throw new Error('Invalid clip range');
        duration += clip.end - clip.start;
        if (clip.title !== undefined && (typeof clip.title !== 'string' || clip.title.length > 160))
            throw new Error('Title is too long');
    }
    if (duration > 600)
        throw new Error('Output is limited to 10 minutes');
}
/** Resolve symlinks before checking containment; never pass remote URLs to FFmpeg. */
export async function mediaSource(root, input) {
    const base = await realpath(root), file = await realpath(resolve(base, input)), rel = relative(base, file);
    if (!rel || rel === '..' || rel.startsWith(`..${process.platform === 'win32' ? '\\' : '/'}`) || isAbsolute(rel))
        throw new Error('Source must stay inside its Brand workspace');
    if (!['.mp4', '.mov', '.webm', '.mkv', '.m4v'].includes(extname(file).toLowerCase()))
        throw new Error('Unsupported video format');
    const info = await stat(file);
    if (!info.isFile() || info.size > 1024 * 1024 * 1024)
        throw new Error('Source must be a video no larger than 1 GiB');
    return file;
}
const html = (text) => text.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] ?? c));
/** Build only controlled finite HTML; instructions cannot introduce scripts or remote media. */
export function compositionHtml(clips, captions = []) {
    let at = 0;
    const body = clips.map((clip, index) => {
        const duration = clip.end - clip.start, start = at;
        at += duration;
        return `<video id="clip-${index}" src="./clip-${index}.mp4" data-start="${start}" data-duration="${duration}" data-has-audio="true" playsinline></video>${clip.title ? `<div id="title-${index}" class="clip title" data-start="${start}" data-duration="${duration}">${html(clip.title)}</div>` : ''}`;
    }).join('');
    const captionHtml = captions.map((cue, index) => `<div id="caption-${index}" class="clip caption" data-start="${cue.start}" data-duration="${cue.end - cue.start}">${html(cue.text)}</div>`).join('');
    return `<!doctype html><html><head><style>html,body{margin:0;background:#141416}#motif{width:1280px;height:720px;position:relative;overflow:hidden}video{position:absolute;width:100%;height:100%;object-fit:contain}.caption{position:absolute;bottom:3%;left:6%;right:6%;font:32px sans-serif;color:white;background:#000c;padding:8px;text-align:center;overflow-wrap:anywhere}.title{position:absolute;bottom:18%;left:6%;right:6%;font:48px sans-serif;color:white;background:#000b;padding:16px;overflow-wrap:anywhere}</style></head><body><div id="motif" data-composition-id="motif" data-width="1280" data-height="720" data-start="0" data-duration="${at}" data-no-timeline>${body}${captionHtml}</div></body></html>`;
}
export function validateTranscript(value) {
    const row = value;
    if (!row || !Array.isArray(row.segments) || row.segments.length > 100000)
        throw new Error('Whisper returned an invalid transcript');
    for (const segment of row.segments) {
        if (!segment || !Number.isFinite(segment.start) || !Number.isFinite(segment.end) || segment.start < 0 || segment.end < segment.start || typeof segment.text !== 'string' || segment.text.length > 100000)
            throw new Error('Whisper returned invalid timestamps');
        if (segment.words !== undefined) {
            if (!Array.isArray(segment.words) || segment.words.length > 100000)
                throw new Error('Whisper returned invalid words');
            let previous = segment.start;
            for (const word of segment.words) {
                if (!word || !Number.isFinite(word.start) || !Number.isFinite(word.end) || word.start < previous || word.end < word.start || word.end > segment.end + 0.05 || typeof word.word !== 'string' || word.word.length > 10000)
                    throw new Error('Whisper returned invalid word timestamps');
                previous = word.end;
            }
        }
    }
    return row;
}
/** Run a structured plan with exact output verification. No model or provider selection occurs here. */
export async function renderEdit(root, plan, options) {
    validateEditPlan(plan);
    plan = { version: 1, source: plan.source, clips: plan.clips.map(clip => ({ ...clip })) };
    options.signal.throwIfAborted();
    const original = await mediaSource(root, plan.source);
    const base = await realpath(root), timeline = join(base, 'timeline');
    await mkdir(timeline, { recursive: true });
    if (await realpath(timeline) !== timeline)
        throw new Error('Timeline must not be symlinked');
    const jobId = randomUUID(), directory = join(timeline, `media-${jobId}`);
    await mkdir(directory, { mode: 0o700 });
    const run = options.run;
    const timeoutMs = options.timeoutMs ?? 30 * 60 * 1000;
    const maxBytes = options.maxBytes ?? 3 * 1024 * 1024 * 1024;
    if (!Number.isSafeInteger(timeoutMs) || timeoutMs <= 0 || timeoutMs > 3600000 || !Number.isSafeInteger(maxBytes) || maxBytes <= 0)
        throw new Error('Invalid media job budget');
    const deadline = new AbortController();
    const timer = setTimeout(() => deadline.abort(new Error('Media job deadline exceeded')), timeoutMs);
    const signal = AbortSignal.any([options.signal, deadline.signal]);
    const source = join(directory, `source${extname(original)}`);
    const checkQuota = async () => {
        let size = 0;
        const visit = async (path) => {
            for (const item of await readdir(path, { withFileTypes: true })) {
                if (item.isSymbolicLink())
                    throw new Error('Job files must not be symlinks');
                const child = join(path, item.name);
                if (item.isDirectory())
                    await visit(child);
                else
                    size += (await stat(child)).size;
                if (size > maxBytes)
                    throw new Error('Media job disk quota exceeded');
            }
        };
        await visit(directory);
    };
    let quotaFailure;
    let checkingQuota = false;
    const quotaTimer = setInterval(() => {
        if (checkingQuota || signal.aborted)
            return;
        checkingQuota = true;
        void checkQuota().catch(() => {
            quotaFailure = new Error('Media job disk quota exceeded or job files changed unsafely');
            deadline.abort(quotaFailure);
        }).finally(() => { checkingQuota = false; });
    }, 500);
    const atomicJson = async (name, value) => {
        const tmp = join(directory, `.${name}.${randomUUID()}.tmp`);
        await writeFile(tmp, JSON.stringify(value), { flag: 'wx', mode: 0o600 });
        await rename(tmp, join(directory, name));
    };
    const stage = async (value) => {
        options.onStage?.(value);
        await atomicJson('status.json', { jobId, stage: value, at: new Date().toISOString() });
    };
    const invoke = async (file, args, timeout = 120000) => {
        signal.throwIfAborted();
        await checkQuota();
        const value = await run({ file, args, cwd: directory, signal, timeout, env: { ...scrubbedParentEnv(), HYPERFRAMES_NO_TELEMETRY: '1', DO_NOT_TRACK: '1', HYPERFRAMES_EXTRACT_CACHE_DIR: 'off' } });
        signal.throwIfAborted();
        await checkQuota();
        return value;
    };
    try {
        // Open once without following the final symlink. Read through this handle,
        // compare inode/size/mtime afterwards, then use only the private copy.
        const input = await open(original, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0));
        try {
            const before = await input.stat();
            if (!before.isFile() || before.size > 1024 * 1024 * 1024 || before.size > maxBytes)
                throw new Error('Source exceeds snapshot budget');
            const output = await open(source + '.partial', 'wx', 0o600);
            try {
                const buffer = Buffer.alloc(1024 * 1024), hash = createHash('sha256');
                let offset = 0;
                for (;;) {
                    signal.throwIfAborted();
                    const { bytesRead } = await input.read(buffer, 0, buffer.length, offset);
                    if (bytesRead === 0)
                        break;
                    hash.update(buffer.subarray(0, bytesRead));
                    offset += bytesRead;
                    if (offset > before.size)
                        throw new Error('Source changed during import');
                    let written = 0;
                    while (written < bytesRead)
                        written += (await output.write(buffer, written, bytesRead - written)).bytesWritten;
                }
                if (options.sourceHash && hash.digest('hex') !== options.sourceHash)
                    throw new Error('Reviewed source changed before execution');
                const after = await input.stat();
                if (offset !== before.size || before.ino !== after.ino || before.size !== after.size || before.mtimeMs !== after.mtimeMs || before.ctimeMs !== after.ctimeMs)
                    throw new Error('Source changed during import');
            }
            finally {
                await output.close();
            }
            await rename(source + '.partial', source);
        }
        finally {
            await input.close();
        }
        await atomicJson('plan.json', plan);
        await stage('probe');
        const probe = JSON.parse((await invoke(options.tools.ffprobe, ['-v', 'error', '-protocol_whitelist', 'file,pipe', '-show_entries', 'format=duration:stream=width,height,codec_type', '-of', 'json', source])).stdout);
        const duration = Number(probe.format?.duration);
        if (!Number.isFinite(duration) || duration <= 0 || duration > 7200 || probe.streams?.some((s) => (s.width ?? 0) > 3840 || (s.height ?? 0) > 2160) || !probe.streams?.some((s) => s.codec_type === 'video'))
            throw new Error('Source duration/streams are unsupported');
        if (plan.clips.some(clip => clip.end > duration))
            throw new Error('Clip extends beyond the source duration');
        await stage('transcribe');
        await invoke(options.tools.ffmpeg, ['-nostdin', '-y', '-protocol_whitelist', 'file,pipe', '-i', source, '-vn', '-ac', '1', '-ar', '16000', '-t', '7200', 'audio.partial.wav']);
        await rename(join(directory, 'audio.partial.wav'), join(directory, 'audio.wav'));
        // OpenAI Whisper local CLI, not a cloud endpoint. Language is auto-detected.
        let last;
        for (let attempt = 0; attempt < 2; attempt++) {
            try {
                await invoke(options.tools.whisper, ['audio.wav', '--model', 'base', '--output_format', 'json', '--word_timestamps', 'True', '--output_dir', directory], 900000);
                last = undefined;
                break;
            }
            catch (error) {
                last = error;
                if (signal.aborted)
                    throw error;
            }
        }
        if (last)
            throw last;
        const transcriptFile = join(directory, 'audio.json');
        if ((await stat(transcriptFile)).size > 8 * 1024 * 1024)
            throw new Error('Transcript is too large');
        const transcript = validateTranscript(JSON.parse(await readFile(transcriptFile, 'utf8')));
        const captions = cutCaptions(transcript, plan.clips);
        await atomicJson('transcript.json', transcript);
        await writeFile(join(directory, 'captions.vtt'), captionsVtt(captions), { flag: 'wx', mode: 0o600 });
        await stage('cut');
        for (const [index, clip] of plan.clips.entries()) {
            await invoke(options.tools.ffmpeg, ['-nostdin', '-y', '-ss', String(clip.start), '-protocol_whitelist', 'file,pipe', '-i', source, '-t', String(clip.end - clip.start), '-map', '0:v:0', '-map', '0:a?', '-c:v', 'libx264', '-c:a', 'aac', '-threads', '2', `clip-${index}.partial.mp4`]);
            await rename(join(directory, `clip-${index}.partial.mp4`), join(directory, `clip-${index}.mp4`));
        }
        await stage('compose');
        await writeFile(join(directory, 'index.html'), compositionHtml(plan.clips, captions));
        await stage('render');
        const output = join(directory, 'output.partial.mp4');
        await invoke(options.tools.hyperframes, ['render', directory, '--output', output, '--workers', '1', '--fps', '30', '--no-best-effort', '--refuse-outside-files', '--no-wait'], 900000);
        await stage('verify');
        if ((await stat(output)).size === 0)
            throw new Error('Render produced an empty file');
        const result = JSON.parse((await invoke(options.tools.ffprobe, ['-v', 'error', '-protocol_whitelist', 'file,pipe', '-show_entries', 'format=duration:stream=codec_type,width,height', '-of', 'json', output])).stdout);
        const expected = plan.clips.reduce((sum, clip) => sum + clip.end - clip.start, 0);
        if (!Number.isFinite(Number(result.format?.duration)) || !result.streams?.some((s) => s.codec_type === 'video') || Math.abs(Number(result.format?.duration) - expected) > 0.25)
            throw new Error('Rendered output failed verification');
        if (probe.streams.some((stream) => stream.codec_type === 'audio') && !result.streams.some((stream) => stream.codec_type === 'audio'))
            throw new Error('Rendered output lost source audio');
        await rename(output, join(directory, 'output.mp4'));
        // Only generated scratch files owned by this completed job are removed.
        // Imported originals, output, reviewed plan and transcript remain untouched.
        for (const scratch of [source, join(directory, 'audio.wav'), join(directory, 'audio.json'), ...plan.clips.map((_, index) => join(directory, `clip-${index}.mp4`))])
            await rm(scratch, { force: true });
        await stage('completed');
        return { jobId, output: join(directory, 'output.mp4'), transcript };
    }
    catch (error) {
        await stage(options.signal.aborted ? 'cancelled' : 'failed');
        throw quotaFailure ?? error;
    }
    finally {
        clearTimeout(timer);
        clearInterval(quotaTimer);
        await rm(source + '.partial', { force: true }).catch(() => { });
    }
}
//# sourceMappingURL=media-pipeline.js.map