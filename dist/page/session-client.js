import { answered, ask, follow, ticket } from 'kehikot-module-protocol/client';
/** Ticketed session routes and the reconnecting feed. Modules supply their own settings and task routes. */
export function sessionClient() {
    return {
        async place(projectPath, key, projectId) {
            return answered(await ask('./api/place', { query: { projectPath, key, ...(projectId ? { projectId } : {}) }, ticket: true }));
        },
        async rekey(projectPath, kehikko) {
            answered(await ask('./api/rekey', { body: { projectPath, kehikko } }));
        },
        async end(session) {
            answered(await ask('./api/end', { body: { session } }));
        },
        async restart(session, why = 'moved') {
            answered(await ask('./api/restart', { body: { session, why } }));
        },
        async assign(projectPath, key, session, own, kehikkoName, replace) {
            answered(await ask('./api/assign', { body: { projectPath, key, session, own, replace, ...(kehikkoName ? { names: { kehikko: kehikkoName } } : {}) } }));
        },
        async doors(session) {
            return answered(await ask('./api/doors', { query: { session }, ticket: true })).changed;
        },
        async showing(page, at) {
            answered(await ask('./api/showing', { body: at ? { page, ...at } : { page } }));
        },
        async rename(projectPath, key, session, label, proof) {
            answered(await ask('./api/rename', { body: { projectPath, key, session, label, ...proof } }));
        },
        async detach(projectPath, key, session, proof) {
            answered(await ask('./api/detach', { body: { projectPath, key, session, ...proof } }));
        },
        async deleteOther(projectPath, key, session, confirm, reviewed) {
            return answered(await ask('./api/delete-other', { body: { projectPath, key, session, confirm, reviewed } }));
        },
        async told(projectPath, session) {
            return answered(await ask('./api/told', { query: { projectPath, session }, ticket: true })).told;
        },
        feed(notices, heard, project, page) {
            /* An EventSource sends no header, so the ticket rides the query (see `stream` in doors.ts). */
            /* The activity list is of the project the page is framed in only: a host files it under that one. */
            return follow('./api/feed', (event, name) => name === 'notice'
                ? heard.notice(event)
                : name === 'activity'
                    ? heard.activity?.(event.items)
                    : name === 'sessions'
                        ? heard.sessions?.(event)
                        : name === 'context'
                            ? heard.context?.(event)
                            : heard.state(event), { query: { ticket: ticket() ?? '', notices: notices ? '1' : '0', ...(project ? { project } : {}), ...(page ? { page } : {}) }, events: ['notice', 'activity', 'sessions', 'context'], onAttachment: (attachment) => {
                    if (attachment === 'attached')
                        heard.attached?.();
                } });
        },
    };
}
export const resumeSettings = {
    async settings(projectPath) {
        return answered(await ask('./api/settings', { query: { projectPath }, ticket: true })).settings;
    },
    async setResume(projectPath, resumeCutOff) {
        return answered(await ask('./api/settings', { body: { projectPath, resumeCutOff } })).settings;
    },
};
