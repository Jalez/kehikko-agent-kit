import { defineSteps, type GherkinWorld, type StepDefinition } from './gherkin.js'

/**
 * The shared steps of "One conversation per place" (`behaviour/one-conversation.feature` in each agent module): what
 * a place opens, runs leaving by themselves, the Inbox item about the others, and Delete. The sentences are the
 * person's; what makes each one true is the module's world (`PlacesWorld`), which drives the real module — its doors,
 * its runs, its stand-in program — in a temporary project. Conversations are named by their titles in the sentences,
 * and the world keeps which id each title is.
 *
 * Every sentence here is one every agent module can say: what only some programs can do (delete their own record of a
 * conversation) is a step of that module's own, so no module carries a definition its features never use.
 */

export interface PlacesWorld extends GherkinWorld {
  /** A conversation started at the space by the person and spoken to: the space's own when it has none. */
  personStarts(space: string, title: string): Promise<void>
  /** A run Root started in the space (`agent.tasks`'s start, through the module's host door). */
  rootStartsRun(space: string, title: string): Promise<void>
  /** A conversation started elsewhere, connected to the space by typing the module's command in it. */
  connectsHere(space: string, title: string): Promise<void>
  /** The record as a release before this one left it: the conversation listed at the space as its last open. */
  leftAsLastOpen(space: string, title: string): Promise<void>
  /** Its turn ends: `done` with nothing more going on, or waiting on the person. */
  turnEnds(title: string, how: 'done' | 'needs-you'): Promise<void>
  /** It is working. */
  works(title: string): Promise<void>
  /** The module's record is written once more (anything the module does writes it); what the sweep needs. */
  recordWritten(): Promise<void>
  /** What opens when the person opens the space, by title ('a new conversation' for none). */
  opens(space: string): Promise<string>
  /** The titles the space lists, its own first. */
  listed(space: string): Promise<string[]>
  /** The module's Inbox items about places' other conversations, as it reports them: label and detail. */
  othersItems(): Promise<{ label: string; detail: string }[]>
  /** Delete pressed beside a conversation of the space, then (when `confirm`) Delete in the question it asked. */
  deletes(space: string, title: string, confirm: boolean): Promise<{ outcome: string; words: string }>
  /** Whether the program still has its own record of the conversation (its transcript or saved session). */
  programHas(title: string): Promise<boolean>
  /** The program's name, as the module says it. */
  readonly program: string
  /** The last answer Delete gave. */
  answer: { outcome: string; words: string } | null
}

const eq = (got: unknown, want: unknown, what: string) => {
  if (JSON.stringify(got) !== JSON.stringify(want)) throw new Error(`${what}: expected ${JSON.stringify(want)}, got ${JSON.stringify(got)}`)
}
const has = (text: string, part: string, what: string) => {
  if (!text.includes(part)) throw new Error(`${what}: expected it to say ${JSON.stringify(part)}, it says ${JSON.stringify(text)}`)
}

export function placesSteps<W extends PlacesWorld>(): StepDefinition<W>[] {
  return defineSteps<W>((define) => {
    define('the space {string} whose own conversation is {string}', (w, space, title) => w.personStarts(String(space), String(title)))
    define('Root started a run {string} in {string}', (w, title, space) => w.rootStartsRun(String(space), String(title)))
    define('{string} was connected to {string} from elsewhere', (w, title, space) => w.connectsHere(String(space), String(title)))
    define('an older release left {string} as the last open in {string}', (w, title, space) => w.leftAsLastOpen(String(space), String(title)))
    define('{string} ends its turn done', (w, title) => w.turnEnds(String(title), 'done'))
    define('{string} ends its turn waiting for the person', (w, title) => w.turnEnds(String(title), 'needs-you'))
    define('{string} is working', (w, title) => w.works(String(title)))
    define('the module writes its record', (w) => w.recordWritten())
    define('the person opens {string}', async (w, space) => {
      ;(w as W & { opened?: string }).opened = await w.opens(String(space))
    })
    define('{string} is on screen', (w, title) => eq((w as W & { opened?: string }).opened, title, 'what opened'))
    define('{string} lists only {string}', async (w, space, title) => eq(await w.listed(String(space)), [title], `what ${String(space)} lists`))
    define('{string} lists {string} and {string}', async (w, space, a, b) => eq(await w.listed(String(space)), [a, b], `what ${String(space)} lists`))
    define('no Inbox item says {string} has other conversations', async (w, space) =>
      eq((await w.othersItems()).filter((one) => one.label.startsWith(`${String(space)} has`)), [], 'the Inbox items'),
    )
    define('the Inbox says {string}', async (w, words) => {
      const items = await w.othersItems()
      if (!items.some((one) => one.label.startsWith(String(words)))) throw new Error(`the Inbox items: none says ${JSON.stringify(words)} — ${JSON.stringify(items)}`)
    })
    define('the item names {string} as {string}', async (w, title, doing) => {
      const items = await w.othersItems()
      const detail = items.map((one) => one.detail).join('; ')
      has(detail, `“${String(title)}” · ${String(doing)}`, 'the item')
    })
    define('the person presses Delete beside {string} in {string}', async (w, title, space) => {
      w.answer = await w.deletes(String(space), String(title), false)
    })
    define('they confirm Delete for {string} in {string}', async (w, title, space) => {
      w.answer = await w.deletes(String(space), String(title), true)
    })
    define('they are asked once, with what is lost: {string}', (w, words) => {
      eq(w.answer?.outcome, 'ask', 'what Delete answered')
      has(w.answer!.words, String(words), 'the question')
    })
    define('they are told it was deleted', (w) => eq(w.answer?.outcome, 'deleted', 'what Delete answered'))
    define('they are told {string}', (w, words) => has(w.answer?.words ?? '', String(words), 'what they were told'))
    define('Delete is refused: {string}', (w, words) => {
      eq(w.answer?.outcome, 'refused', 'what Delete answered')
      has(w.answer!.words, String(words), 'why')
    })
    define('the program still has {string}', async (w, title) => eq(await w.programHas(String(title)), true, `whether ${w.program} still has it`))
  })
}
