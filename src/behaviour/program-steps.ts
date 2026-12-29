import { conversationMenu } from './rows.js'
import type { RowControls } from '../page/conversation-actions.js'
import { defineSteps } from './gherkin.js'

interface Assertions {
  (value: unknown): {
    toEqual(expected: unknown): void
    toContainEqual(expected: unknown): void
    toMatchObject(expected: object): void
    toContain(value: string): void
    toBeNull(): void
    toHaveLength(length: number): void
    toBe(expected: boolean): void
  }
  objectContaining(value: object): unknown
  arrayContaining(value: string[]): unknown
}

interface Controls {
  name: string
  header: readonly { id: string; kind: string; options?: readonly (RowControls & { id: string; label: string })[] }[]
  footer: readonly { id: string }[]
}

export function menuStepsFor<Row extends Controls>(rows: readonly Row[], command: string, expect: Assertions) {
  return defineSteps<{ controls: Row; args: string[] }>(step => {
    // Choose another conversation and control context
    step("the introduction is open beside a build conversation", w => {
      w.controls = rows[0]!
    })
    step("I inspect the conversation menu", w => {
      const menu = w.controls.header.find(item => item.id === 'conversation')
      if (menu?.kind !== 'switch' || !menu.options) throw Error('Missing chooser')
      w.args = menu.options.map(option => option.label)
    })
    step("I can switch, start or disconnect and inspect the notes", async w => {
      expect(w.args).toEqual(['Write the intro', 'Fix the build', 'New conversation'])
      const options = w.controls.header.find(item => item.id === 'conversation')?.options
      if (!options) throw Error('Missing chooser')
      expect(options.map(({ id }) => id)).toEqual(['a1', 'b2', 'new-conversation'])
      const [intro, build, start] = options
      if (!intro || !build || !start) throw Error('Missing conversation option')
      expect(intro.edit?.text).toEqual('Write the intro')
      expect(intro.remove).toEqual(undefined)
      expect(build.edit?.text).toEqual('Fix the build')
      expect(build.remove?.confirm).toContain('history will be kept')
      expect(Boolean(intro.token && build.token && intro.token !== build.token)).toBe(true)
      expect([start.edit, start.remove, start.token]).toEqual([undefined, undefined, undefined])
      const { actions, changes } = conversationMenu()
      const edit = { item: 'conversation', value: intro.id, token: intro.token, pass: 'edit' }
      const remove = { item: 'conversation', value: build.id, token: build.token, pass: 'remove' }
      expect(await actions.press({ ...edit, optionAction: 'delete' }) === true).toBe(false)
      expect(await actions.press({ ...edit, optionAction: 'edit', text: 'Draft' })).toBe(true)
      expect(await actions.press({ ...remove, optionAction: 'delete' })).toBe(true)
      expect(changes).toEqual([['edit', 'a1', 'Draft'], ['delete', 'b2']])
      expect(w.controls.header).toContainEqual(expect.objectContaining({ id: 'told' }))
    })
    step("I can compact while clearing requires confirmation", w => {
      expect(w.controls.footer).toContainEqual(expect.objectContaining({ id: 'compact' }))
      expect(w.controls.footer).toContainEqual(expect.objectContaining({ id: 'clear', confirm: true }))
    })

    // Connect an unplaced conversation
    step("a new conversation, not connected yet", w => {
      w.controls = rows.find(row => row.name === 'a new conversation, not connected yet')!
    })
    step("I inspect the footer", w => {
      w.args = w.controls.footer.map(item => item.id)
    })
    step("the footer offers copy-here", w => {
      expect(w.controls.footer.find(item => item.id === 'copy-here')).toMatchObject({ copy: { plain: command } })
    })

    // Recover after the project moves
    step("the session ended, its folder renamed", w => {
      w.controls = rows.find(row => row.name === 'the session ended, its folder renamed')!
    })
    step("the footer offers restart-moved and dismiss-moved and resume", w => {
      expect(w.args).toEqual(expect.arrayContaining(["restart-moved", "dismiss-moved", "resume"]))
    })

    // Inspect a failed installation and retry
    step("nothing connected, the program missing", w => {
      w.controls = rows.find(row => row.name === 'nothing connected, the program missing')!
    })
    step("the footer offers install-log and try-again", w => {
      expect(w.args).toEqual(expect.arrayContaining(["install-log", "try-again"]))
    })
  })
}

const auth = { epic: 'auth', parts: [], kehikko: { key: 'k1a2b3c4' }, kehikkoName: 'Development' }

type Result<T> = { ok: true; value: T } | { ok: false; error: string }

export function connectionStepsFor<RecordData extends { sessions: object }>(
  expect: Assertions,
  { readPlaces, ownOf, placeKey, disconnect, isDetached, assign }: {
    readPlaces(project: string): Result<RecordData>
    ownOf(record: RecordData, key: string): string | null
    placeKey(place: typeof auth): string
    disconnect(project: string, id: string): { ok: true } | { ok: false; error: string }
    isDetached(record: RecordData, id: string): boolean
    assign(project: string, place: typeof auth, id: string, options: { own: true }): Result<RecordData>
  },
) {
  function record(project: string) {
    const result = readPlaces(project)
    if (!result.ok) throw Error(result.error)
    return result.value
  }

  return defineSteps<{ project: string }>(step => {
    step('I disconnect the own conversation in Auth', w => {
      const id = ownOf(record(w.project), placeKey(auth))
      if (!id) throw Error('Auth has no conversation')
      const result = disconnect(w.project, id)
      if (!result.ok) throw Error(result.error)
    })
    step('Auth has no owner and the disconnected session is kept', w => {
      const places = record(w.project)
      expect(ownOf(places, placeKey(auth))).toBeNull()
      expect(Object.keys(places.sessions).filter(id => isDetached(places, id))).toHaveLength(1)
    })
    step('I reconnect the detached session as the own conversation', w => {
      const places = record(w.project)
      const id = Object.keys(places.sessions).find(id => isDetached(places, id))
      if (!id) throw Error('Missing detached conversation')
      const result = assign(w.project, auth, id, { own: true })
      if (!result.ok) throw Error(result.error)
      expect(isDetached(result.value, id)).toBe(false)
    })
  })
}

export class ProgramScenario<Row> {
  id = ''
  args: string[] = []
  events: string[] = []
  constructor(public controls: Row) {}
  text = ''
  async end() {
    this.events.length = 0
    this.args.length = 0
  }
}

export function sessionStepsFor(
  expect: Assertions, name: string,
  program: { newId(): string; isId(id: string): boolean; resume(id: string, title: string): string[] },
  launch: (id: string) => string[], initial: (id: string) => string[], resumed: (id: string) => string[],
) {
  return defineSteps<{ id: string; args: string[] }>(step => {
    step(`a new ${name} conversation`, w => {
      w.id = program.newId()
      expect(program.isId(w.id)).toBe(true)
    })
    step('I start Auth', w => { w.args = launch(w.id) })
    step(`the initial launch uses the ${name} start arguments`, w => expect(w.args).toEqual(initial(w.id)))
    step('I reopen the recorded conversation', w => { w.args = program.resume(w.id, 'Auth') })
    step('the launch selects its exact session', w => expect(w.args).toEqual(resumed(w.id)))
  })
}

export function manualSkillSteps(
  expect: Assertions, command: string,
  notes: (skills: { name: string; description: string; implicit: false; state: 'callable'; by: string; module: string }[]) => string | null | undefined,
) {
  return defineSteps<{ text: string }>(step => {
    step('a module offers a manual skill', w => { w.text = 'show-plan' })
    step('the session notes list it', w => {
      w.text = notes([{ name: w.text, description: 'Read the plan', implicit: false, state: 'callable', by: 'Plans', module: 'plans' }])!
    })
    step('I see the command and who may invoke it', w => {
      expect(w.text).toContain(command)
      expect(w.text).toContain('Read the plan Only when the person types it.')
    })
  })
}
