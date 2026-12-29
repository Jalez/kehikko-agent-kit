import type { RowProof } from './conversation-actions.js'
import { answered, ask, follow, ticket } from 'kehikot-module-protocol/client'
import type { Told } from './told.js'

export interface SessionClient<Listing, ActivityRow, Metered, Notice, SessionsChanged, Stated> {
  place(projectPath: string, key: string, projectId?: string | null): Promise<Listing>
  rekey(projectPath: string, kehikko: { key: string; name: string; id?: number }): Promise<void>
  end(session: string): Promise<void>
  restart?(session: string, why?: 'moved' | 'doors' | 'folders'): Promise<void>
  assign?(projectPath: string, key: string, session: string, own: boolean, kehikkoName?: string, replace?: readonly string[]): Promise<void>
  doors?(session: string): Promise<{ added: string[]; removed: string[]; moved?: string[] } | null>
  showing?(page: string, at: { projectPath: string; key: string; kehikkoName: string; partNames: string[]; onScreen: boolean } | null): Promise<void>
  rename(projectPath: string, key: string, session: string, label: string, proof: RowProof): Promise<void>
  detach(projectPath: string, key: string, session: string, proof?: RowProof): Promise<void>
  deleteOther(projectPath: string, key: string, session: string, confirm: boolean, reviewed?: string): Promise<{ outcome: 'ask'; reviewed?: string; lost: string } | { outcome: 'deleted'; said: string } | { outcome: 'refused'; why: string }>
  told?(projectPath: string, session: string): Promise<Told | null>
  feed?(notices: boolean, heard: { state(stated: Stated): void; notice(notice: Notice): void; activity?(items: ActivityRow[]): void; sessions?(event?: SessionsChanged): void; context?(said: Metered): void; attached?(): void }, project?: string | null, page?: string): () => void
}

/** Ticketed session routes and the reconnecting feed. Modules supply their own settings and task routes. */
export function sessionClient<Listing, ActivityRow, Metered, Notice, SessionsChanged, Stated>(): SessionClient<Listing, ActivityRow, Metered, Notice, SessionsChanged, Stated> {
  return {
    async place(projectPath, key, projectId) {
      return answered(await ask<Listing>('./api/place', { query: { projectPath, key, ...(projectId ? { projectId } : {}) }, ticket: true }))
    },
    async rekey(projectPath, kehikko) {
      answered(await ask('./api/rekey', { body: { projectPath, kehikko } }))
    },
    async end(session) {
      answered(await ask('./api/end', { body: { session } }))
    },
    async restart(session, why = 'moved') {
      answered(await ask('./api/restart', { body: { session, why } }))
    },
    async assign(projectPath, key, session, own, kehikkoName, replace) {
      answered(await ask('./api/assign', { body: { projectPath, key, session, own, replace, ...(kehikkoName ? { names: { kehikko: kehikkoName } } : {}) } }))
    },
    async doors(session) {
      return answered(await ask<{ ok: true; changed: { added: string[]; removed: string[]; moved?: string[] } | null }>('./api/doors', { query: { session }, ticket: true })).changed
    },
    async showing(page, at) {
      answered(await ask('./api/showing', { body: at ? { page, ...at } : { page } }))
    },
    async rename(projectPath, key, session, label, proof) {
      answered(await ask('./api/rename', { body: { projectPath, key, session, label, ...proof } }))
    },
    async detach(projectPath, key, session, proof) {
      answered(await ask('./api/detach', { body: { projectPath, key, session, ...proof } }))
    },
    async deleteOther(projectPath, key, session, confirm, reviewed) {
      return answered(await ask<{ ok: true } & ({ outcome: 'ask'; reviewed?: string; lost: string } | { outcome: 'deleted'; said: string } | { outcome: 'refused'; why: string })>('./api/delete-other', { body: { projectPath, key, session, confirm, reviewed } }))
    },
    async told(projectPath, session) {
      return answered(await ask<{ ok: true; told: Told | null }>('./api/told', { query: { projectPath, session }, ticket: true })).told
    },
    feed(notices, heard, project, page) {
      /* An EventSource sends no header, so the ticket rides the query (see `stream` in doors.ts). */
      /* The activity list is of the project the page is framed in only: a host files it under that one. */
      return follow<Stated | Notice | { items: ActivityRow[] } | SessionsChanged | Metered>(
        './api/feed',
        (event, name) => name === 'notice'
            ? heard.notice(event as Notice)
            : name === 'activity'
              ? heard.activity?.((event as { items: ActivityRow[] }).items)
              : name === 'sessions'
                ? heard.sessions?.(event as SessionsChanged)
                : name === 'context'
                  ? heard.context?.(event as Metered)
                  : heard.state(event as Stated),
        { query: { ticket: ticket() ?? '', notices: notices ? '1' : '0', ...(project ? { project } : {}), ...(page ? { page } : {}) }, events: ['notice', 'activity', 'sessions', 'context'], onAttachment: (attachment) => {
          if (attachment === 'attached') heard.attached?.()
        } },
      )
    },
  }
}

export interface ResumeSettings {
  settings?(projectPath: string): Promise<{ resumeCutOff: boolean }>
  setResume?(projectPath: string, resumeCutOff: boolean): Promise<{ resumeCutOff: boolean }>
}

export const resumeSettings: ResumeSettings = {
  async settings(projectPath) {
    return answered(await ask<{ ok: true; settings: { resumeCutOff: boolean } }>('./api/settings', { query: { projectPath }, ticket: true })).settings
  },
  async setResume(projectPath, resumeCutOff) {
    return answered(await ask<{ ok: true; settings: { resumeCutOff: boolean } }>('./api/settings', { body: { projectPath, resumeCutOff } })).settings
  },
}
