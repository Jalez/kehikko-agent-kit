import { topOf } from './top.js';
export const SIGNALS = {
    UserPromptSubmit: 'working',
    PostToolUse: 'working',
    PermissionRequest: 'needs-you',
    AskUser: 'needs-you',
    Stop: 'finished',
    Interrupt: 'finished',
};
export function sessionIdentity(pattern, lineage, settled, sessions) {
    return {
        settled,
        sessions,
        isId: (id) => pattern.test(id),
        topOf: (path, id) => topOf(id, (one) => lineage(path, one)),
    };
}
export function sessionAliases(pattern, onLearn) {
    const aliases = new Map();
    return {
        learnSession(opened, session) {
            if (!pattern.test(opened) || !pattern.test(session))
                return;
            aliases.delete(opened);
            aliases.set(opened, session);
            onLearn?.(session);
            while (aliases.size > 1024)
                aliases.delete(aliases.keys().next().value);
        },
        learnedSession: (opened) => aliases.get(opened) ?? null,
    };
}
