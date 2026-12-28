import { realpathSync } from 'node:fs';
export function spellings(path) {
    const out = new Set([path]);
    try {
        out.add(realpathSync(path));
    }
    catch {
        /* Not there. */
    }
    return out;
}
