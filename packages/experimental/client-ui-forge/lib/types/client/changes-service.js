/**
 * The changes view's face for other Client plugins, which the forge panel provides as `ctx.forgeChanges`: the
 * changes tab's addresses and kinds, opening a view, the titles of Host lenses, and line annotation sources.
 */
import { changesAddress, parseChangesAddress } from "./changes-address.js";
/** The position of an ordered entry, 0 without an `order`. */
function positionOf(entry) {
    return entry.order ?? 0;
}
/** Entries kept by identity in registration order, published sorted by `order`. */
class OrderedEntries {
    what;
    entries = [];
    listeners = new Set();
    constructor(what) {
        this.what = what;
    }
    getSnapshot = () => this.entries;
    subscribe = (listener) => {
        this.listeners.add(listener);
        return () => { this.listeners.delete(listener); };
    };
    add(entry) {
        if (this.entries.some(item => item.id === entry.id))
            throw new Error(`forge-panel: a ${this.what} "${entry.id}" is already registered`);
        // A stable sort keeps registration order among equal positions.
        this.publish([...this.entries, entry].sort((a, b) => positionOf(a) - positionOf(b)));
        return () => { this.publish(this.entries.filter(item => item !== entry)); };
    }
    publish(next) {
        if (next.length === this.entries.length && next.every((item, index) => item === this.entries[index]))
            return;
        this.entries = next;
        for (const listener of [...this.listeners])
            listener();
    }
}
/**
 * The changes view's face for other Client plugins. Registrations return their disposer, which the registering plugin
 * holds in its own `ctx.effect` so a registration lives exactly as long as that plugin.
 */
export class ForgeChangesService {
    sidebar;
    extensions;
    kinds;
    /** Titles of Host lenses in display order. */
    lenses;
    /** Annotation sources in stacking order. */
    annotationSources;
    lensEntries = new OrderedEntries('lens description');
    sourceEntries = new OrderedEntries('annotation source');
    /**
     * @param sidebar - the right sidebar's open path.
     * @param extensions - the Host's registered lenses and annotation limit, or null before the Host reports them.
     * @param kinds - tab kind of the changes view.
     */
    constructor(sidebar, extensions, kinds) {
        this.sidebar = sidebar;
        this.extensions = extensions;
        this.kinds = kinds;
        this.lenses = this.lensEntries;
        this.annotationSources = this.sourceEntries;
    }
    /**
     * Mint the address of a changes view.
     * @param target - Session and source.
     * @returns the `dsh-resource://forge-changes/…` address.
     */
    address(target) {
        return changesAddress(target);
    }
    /**
     * Read the Session and source back out of a changes address.
     * @param address - a resource address.
     * @returns the target, or undefined for an address the forge panel did not mint.
     */
    parse(address) {
        return parseChangesAddress(address);
    }
    /**
     * Open or reveal a changes view in the shown Session's right sidebar, scrolled to `params.path` with the lens
     * `params.lens` chosen.
     * @param target - Session and source; the Session must be the one the sidebar shows.
     * @param params - file to scroll to and lens to choose.
     * @throws when `target.sessionId` is not the Session the sidebar shows.
     */
    open(target, params) {
        if (this.sidebar.mounted() !== target.sessionId) {
            throw new Error(`forge-panel: Session ${target.sessionId} is not the Session the sidebar shows`);
        }
        this.sidebar.openResource(changesAddress(target), params);
    }
    /**
     * Describe the title of a Host lens. A lens the Host registers without a description shows its identity.
     * @param description - the lens identity, title, and position.
     * @returns the disposer that withdraws the description.
     * @throws when another description holds the identity.
     */
    describeLens(description) {
        return this.lensEntries.add(description);
    }
    /**
     * Register a line annotation source; its `forge.diff.line.annotation` entry, keyed by `source.id`, draws each one.
     * @param source - the source.
     * @returns the disposer that withdraws the source and its annotations.
     * @throws when another source holds the identity.
     */
    registerAnnotations(source) {
        return this.sourceEntries.add(source);
    }
}
//# sourceMappingURL=changes-service.js.map