/** Canonical identities for change requests. */
import { brandString } from '@deepseek-ai/dsh-brand';
/**
 * Build the canonical identity of a change request. Host, owner, and name
 * compare case-insensitively, as they do on the hosts this vocabulary serves.
 * @param ref - change request to identify.
 * @returns `<forge>:<host>/<owner>/<name>#<number>` in lowercase.
 */
export function changeRequestKey(ref) {
    const { forge, host, owner, name } = ref.repository;
    return brandString(`${forge}:${host}/${owner}/${name}#${ref.number}`.toLowerCase());
}
//# sourceMappingURL=keys.js.map