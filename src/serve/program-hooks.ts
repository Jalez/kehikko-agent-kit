import type { Program, State } from '../run/program-types.js'
import { topOf, type Lineage } from './top.js'

export const SIGNALS: Record<string, State> = {
  UserPromptSubmit: 'working',
  PostToolUse: 'working',
  PermissionRequest: 'needs-you',
  AskUser: 'needs-you',
  Stop: 'finished',
  Interrupt: 'finished',
}

export function sessionIdentity<RecordType>(
  pattern: RegExp,
  lineage: (path: string, id: string) => Promise<Lineage | null | undefined>,
  settled: Program<unknown, RecordType>['settled'],
  sessions: Program<unknown, RecordType>['sessions'],
) {
  return {
    settled,
    sessions,
    isId: (id: string) => pattern.test(id),
    topOf: (path: string, id: string) => topOf(id, (one) => lineage(path, one)),
  }
}

export function sessionAliases(pattern: RegExp, onLearn?: (session: string) => void) {
  const aliases = new Map<string, string>()
  return {
    learnSession(opened: string, session: string): void {
      if (!pattern.test(opened) || !pattern.test(session)) return
      aliases.delete(opened)
      aliases.set(opened, session)
      onLearn?.(session)
      while (aliases.size > 1024) aliases.delete(aliases.keys().next().value!)
    },
    learnedSession: (opened: string): string | null => aliases.get(opened) ?? null,
  }
}
