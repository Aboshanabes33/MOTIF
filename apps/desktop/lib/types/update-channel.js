/**
 * Read the packaged channel; older manifests retain their existing nightly behavior.
 * @param manifest Parsed application manifest.
 * @returns Validated channel. Invalid explicit values reject instead of changing feeds.
 */
export function desktopUpdateChannel(manifest) {
    if (typeof manifest !== 'object' || manifest === null)
        throw new Error('desktop update: invalid application manifest');
    if (!('dshDesktopUpdateChannel' in manifest))
        return 'nightly';
    const channel = manifest.dshDesktopUpdateChannel;
    if (channel !== 'nightly' && channel !== 'stable')
        throw new Error('desktop update: invalid packaged channel');
    return channel;
}
//# sourceMappingURL=update-channel.js.map