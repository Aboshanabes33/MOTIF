/** Directory navigation derived only from the files in one loaded diff. */
import { assertNever } from '@deepseek-ai/dsh-util-values';
function childrenOf(directory) {
    const directories = [...directory.directories.values()].map((child) => {
        let leaf = child;
        let name = child.name;
        while (leaf.files.length === 0 && leaf.directories.size === 1) {
            for (const next of leaf.directories.values()) {
                name += `/${next.name}`;
                leaf = next;
            }
        }
        return { kind: 'directory', path: leaf.path, name, children: childrenOf(leaf) };
    });
    const files = directory.files.map((file) => ({ kind: 'file', path: file.path, name: file.path.slice(file.path.lastIndexOf('/') + 1), file }));
    const ordered = (nodes) => nodes.sort((a, b) => a.name < b.name ? -1 : a.name > b.name ? 1 : 0);
    return [...ordered(directories), ...ordered(files)];
}
/**
 * Build a directory-first tree, compacting directories with a single directory child.
 * @param files - changed files; Git paths use forward slashes, including on Windows.
 * @returns the root's children in stable name order.
 */
export function changedFileTree(files) {
    const root = { path: '', name: '', directories: new Map(), files: [] };
    for (const file of files) {
        let directory = root;
        for (const name of file.path.split('/').slice(0, -1)) {
            let child = directory.directories.get(name);
            if (child === undefined) {
                child = { path: directory.path === '' ? name : `${directory.path}/${name}`, name, directories: new Map(), files: [] };
                directory.directories.set(name, child);
            }
            directory = child;
        }
        directory.files.push(file);
    }
    return childrenOf(root);
}
/**
 * Read every file in the tree's depth-first display order, independent of navigation folds and filtering.
 * @param nodes - the complete directory-first tree.
 * @returns the original file objects in display order.
 */
export function filesInTreeOrder(nodes) {
    return nodes.flatMap((node) => {
        switch (node.kind) {
            case 'file': return [node.file];
            case 'directory': return filesInTreeOrder(node.children);
            /* v8 ignore next -- closed ChangedFileNode union exhaustiveness guard */
            default: return assertNever(node, 'ChangedFileNode');
        }
    });
}
/**
 * Find the viewed files and the directories whose every file is viewed, which the tree draws subdued.
 * @param nodes - the complete directory-first tree.
 * @param viewed - paths of the files marked viewed at their current change.
 * @returns the paths of those files and directories.
 */
export function viewedNodes(nodes, viewed) {
    const done = new Set();
    const visit = (node) => {
        switch (node.kind) {
            case 'file':
                if (!viewed.has(node.path))
                    return false;
                break;
            case 'directory': {
                // Every child is visited, so viewed files below an unviewed sibling still count.
                const children = node.children.map(visit);
                if (!children.every(Boolean))
                    return false;
                break;
            }
            /* v8 ignore next -- closed ChangedFileNode union exhaustiveness guard */
            default: return assertNever(node, 'ChangedFileNode');
        }
        done.add(node.path);
        return true;
    };
    for (const node of nodes)
        visit(node);
    return done;
}
/**
 * Keep matching files and their ancestors without changing directory identities.
 * @param nodes - the complete compacted tree.
 * @param query - case-insensitive text matched against current and previous paths.
 * @returns matching branches, or the original tree for an empty query.
 */
export function filterFileTree(nodes, query) {
    const needle = query.trim().toLowerCase();
    if (needle === '')
        return nodes;
    return nodes.flatMap((node) => {
        if (node.kind === 'file')
            return [node.path, node.file.previousPath ?? ''].some(path => path.toLowerCase().includes(needle)) ? [node] : [];
        const children = filterFileTree(node.children, needle);
        return children.length === 0 ? [] : [{ ...node, children }];
    });
}
//# sourceMappingURL=file-tree.js.map