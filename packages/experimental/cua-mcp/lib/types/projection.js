/** One projected text block. */
function text(value) {
    return { type: 'text', text: value };
}
/**
 * Project a settled `cua_run_code` outcome onto an MCP call result.
 * Result text keeps the model-facing rendering, except that a failure's message drops DSH's `Error: ` prefix because
 * `isError` already marks it. Images the program inspected, and any image a nested call deferred, follow in
 * emission order as inline Base64 blocks of the version the program observed, so pixel coordinates in the
 * program's text match the delivered image. Other block kinds are named, not rendered.
 * @param result - Settled DSH execution outcome.
 * @param deferred - Deferred context messages the execution produced, in order.
 * @param delivery - Attachment store and the provider's request target.
 * @param signal - Cancels pending image reads.
 * @returns The MCP result; `isError` mirrors the DSH outcome.
 */
export async function projectToolResult(result, deferred, delivery, signal) {
    const content = [];
    const failure = result.isError ? result.error.message : undefined;
    const blocks = [...result.content, ...deferred.flatMap(message => message.content)];
    for (const block of blocks) {
        switch (block.type) {
            case 'text':
                // A client that renders isError results adds its own error marker, which DSH's rendering of the message would repeat.
                content.push(text(failure !== undefined && block.text === `Error: ${failure}` ? failure : block.text));
                break;
            case 'image': {
                const target = delivery.target(block.attachment);
                const image = target === undefined
                    ? await delivery.attachments.readImage(block.attachment, signal)
                        .then(stored => ({ data: stored.data, mediaType: stored.ref.mediaType }))
                    : await delivery.attachments.readImageRequest(block.attachment, target, signal);
                content.push({ type: 'image', data: Buffer.from(image.data).toString('base64'), mimeType: image.mediaType });
                break;
            }
            default:
                // Merge-extensible block kinds without an MCP rendering are named so the caller sees the omission.
                content.push(text(`[${block.type} content omitted]`));
        }
    }
    return result.isError ? { content, isError: true } : { content };
}
//# sourceMappingURL=projection.js.map