import { vouchPressPass } from 'kehikot-module-protocol/serve'
import { conversationScope, VIEW } from '../page/conversations.js'
import type { NamedPlace } from '../run/place.js'
import type { AssignOptions } from '../record/belong.js'

type Written = { ok: true } | { ok: false; error: string }
export interface SessionDoors {
  ID?: string
  validateReplacement?: boolean
  refreshOnDetach?: boolean
  isId(id: string): boolean
  readPlaceKey(key: string): NamedPlace | null
  projectRoot(path: string | null): { ok: true; value: string } | { ok: false }
  assign(project: string | null, place: NamedPlace, id: string, options: AssignOptions): Written
  rename?(project: string, key: string, id: string, label: string): Written
  detach(project: string | null, key: string, id: string): Written
  theRuns(): {
    find?(id: string): { state?: string | null; decision?: unknown } | null | undefined
    end(id: string): boolean
    restartIn(id: string, why: 'doors' | 'folders' | 'moved'): true | string
    recorded(): void
    show(page: string, showing: { projectPath: string; key: string; place: NamedPlace; onScreen: boolean } | null): boolean
    doorsChanged(id: string): Promise<unknown>
  }
}

const ok = (body: unknown) => ({ status: 200, body })
const bad = (error: string, status = 400) => ({ status, body: { ok: false, error } })

/** Session controls for the page only. The caller must verify the page ticket before dispatch. */
export async function sessionDoors(method: string, path: string, query: URLSearchParams, body: Record<string, unknown> | null,
  { ID, validateReplacement, refreshOnDetach, isId, readPlaceKey, projectRoot, assign, rename, detach, theRuns }: SessionDoors) {
  /* End a running session, because a person chose that one. Never asked OF a
     person: nothing is refused for want of one being ended (see live.ts). */
  if (path === '/api/end' && method === 'POST') {
    const id = typeof body?.session === 'string' ? body.session : ''
    if (!isId(id)) return bad('that is not a session id')
    return ok({ ok: true, ended: theRuns().end(id) })
  }

  /* Resume a running session in its project's new folder, because a person pressed that: the
     folder was renamed while it ran. Refused while it is working (see `restartIn` in live.ts). */
  if (path === '/api/restart' && method === 'POST') {
    const id = typeof body?.session === 'string' ? body.session : ''
    if (!isId(id)) return bad('that is not a session id')
    const done = theRuns().restartIn(id, body?.why === 'doors' ? 'doors' : body?.why === 'folders' ? 'folders' : 'moved')
    return done === true ? ok({ ok: true }) : bad(done, 409)
  }

  /* A person's say about where a conversation belongs: "Make this the kehikko's own" for the one on
     screen (`own`). `/kehikot-here` assigns through its own door below. */
  if (path === '/api/assign' && method === 'POST') {
    const id = typeof body?.session === 'string' ? body.session : ''
    const key = typeof body?.key === 'string' ? body.key : ''
    const place = readPlaceKey(key)
    if (!isId(id)) return bad('that is not a session id')
    if (!place) return bad('that is not a place')
    const names = (typeof body?.names === 'object' && body.names !== null ? body.names : {}) as { kehikko?: unknown }
    const replace = body?.replace
    if (validateReplacement && replace !== undefined && (!Array.isArray(replace) || body?.own !== true || !replace.every(one => typeof one === 'string' && isId(one)))) {
      return bad('Invalid conversations to replace.')
    }
    const written = assign(typeof body?.projectPath === 'string' ? body.projectPath : null, { ...place, ...(typeof names.kehikko === 'string' ? { kehikkoName: names.kehikko.slice(0, 120) } : {}) }, id, { own: body?.own === true, ...(Array.isArray(body?.replace) ? { replace: body.replace } : {}) })
    if (written.ok) theRuns().recorded()
    return written.ok ? ok({ ok: true }) : bad(written.error)
  }

  /* What this page has on screen: its project, its place, and whether its kehikko has a program
     container — what `/kehikot-here` assigns to. Said by the page on every change and as its feed
     opens; kept only while that feed is open. */
  if (path === '/api/showing' && method === 'POST') {
    const page = typeof body?.page === 'string' && /^[A-Za-z0-9_-]{8,64}$/.test(body.page) ? body.page : null
    if (!page) return bad('that is not a page')
    const key = typeof body?.key === 'string' ? body.key : ''
    const place = readPlaceKey(key)
    const root = place ? projectRoot(typeof body?.projectPath === 'string' ? body.projectPath : null) : null
    if (!place || !root?.ok) {
      theRuns().show(page, null)
      return ok({ ok: true, showing: false })
    }
    const names = Array.isArray(body?.partNames) ? body.partNames.slice(0, place.parts.length).map((one) => (typeof one === 'string' ? one.slice(0, 120) : '')) : []
    const kept = theRuns().show(page, {
      projectPath: root.value,
      key,
      place: {
        ...place,
        ...(typeof body?.kehikkoName === 'string' ? { kehikkoName: body.kehikkoName.slice(0, 120) } : {}),
        ...(names.length === place.parts.length && names.every(Boolean) ? { partNames: names } : {}),
      },
      onScreen: body?.onScreen === true,
    })
    /* Not kept when the page's feed is not open: it says it again as the feed opens. */
    return ok({ ok: true, showing: kept })
  }

  /* Which doors a running session would be given now that it was not: the line offering a restart. */
  if (path === '/api/doors' && method === 'GET') {
    const id = query.get('session') ?? ''
    if (!isId(id)) return bad('that is not a session id')
    return ok({ ok: true, changed: await theRuns().doorsChanged(id) })
  }

  // The older recovery panel uses ticketed detach without an option press.
  if (method === 'POST' && (path === '/api/rename' || (path === '/api/detach' && (body?.token !== undefined || body?.pass !== undefined)))) {
    const action = path === '/api/rename' ? 'edit' : 'delete'
    const proof = typeof body?.pass === 'string' ? await vouchPressPass(body.pass) : null
    if (!ID || !proof || !(await verifiedOption(proof, ID, action, body))) return bad('Choose this conversation again.', 403)
  }

  if (path === '/api/rename' && method === 'POST') {
    const { session, key, label, projectPath } = body ?? {}
    if (!rename || typeof session !== 'string' || !isId(session) || typeof key !== 'string' || !readPlaceKey(key) ||
        typeof label !== 'string' || !label.trim() || label.trim().length > 200 || typeof projectPath !== 'string') return bad('Invalid conversation or name.')
    const root = projectRoot(projectPath)
    if (!root.ok) return bad('Unknown project.')
    const written = rename(root.value, key, session, label.trim())
    if (!written.ok) return bad(written.error)
    theRuns().recorded()
    return ok({ ok: true })
  }

  /* Take a session off a place. The session is kept, and so is its transcript:
     it goes back among the ones that can be attached. */
  if (path === '/api/detach' && method === 'POST') {
    const id = typeof body?.session === 'string' ? body.session : ''
    const key = typeof body?.key === 'string' ? body.key : ''
    if (!isId(id)) return bad('that is not a session id')
    const run = theRuns().find?.(id)
    if (run?.decision || run?.state === 'working' || run?.state === 'needs-you') return bad('Wait for this conversation to finish or answer it first.')
    const written = detach(typeof body?.projectPath === 'string' ? body.projectPath : null, key, id)
    if (refreshOnDetach && written.ok) theRuns().recorded()
    return written.ok ? ok({ ok: true }) : bad(written.error)
  }

  return null
}

/** Older protocol versions omit the option fields, so they cannot authorize a row mutation. */
export async function verifiedOption(proof: Record<string, unknown>, module: string, action: 'edit' | 'delete', body: Record<string, unknown> | null) {
  return proof.person === true && proof.module === module && proof.item === VIEW &&
    proof.optionAction === action && typeof body?.session === 'string' && proof.value === body.session &&
    typeof body.projectPath === 'string' && typeof body.key === 'string' &&
    typeof body.token === 'string' && proof.token === body.token &&
    body.token.startsWith((await conversationScope(body.projectPath, body.key)) + '-') &&
    (action === 'edit' ? typeof body.label === 'string' && proof.text === body.label : proof.text === undefined)
}
