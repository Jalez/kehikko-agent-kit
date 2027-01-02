# kehikot-agent-kit

What Kehikot's agent modules share. Each of them is a terminal holding one program's conversations; what
is the same in all of them lives here once, and what is a program's stays in its module. This package
knows no program, no vendor and no module.

| import | what it is |
|---|---|
| `kehikot-agent-kit/page/frames` | `keepFramesComing`: draws a frame the window owes, from a timer |
| `kehikot-agent-kit/page/keep-last` | `useKeepLast`, `lastRow`: the last line kept out from under the host's rows, with no resize |
| `kehikot-agent-kit/page/land-on` | `landOn`, `releaseGate`: Go to it lands on the question in its conversation, or says why not; a held key is never typed into it |
| `kehikot-agent-kit/page/session-view` | `sessionOf`, `onOpenedLand`: the `agent.tasks` view shows any conversation by its own id, and lands when the host's `opened` carries `go` |
| `kehikot-agent-kit/page/let-go` | `letGo`: a socket let go of before it has opened, which is not a failure |
| `kehikot-agent-kit/page/terminal-view` | `TerminalView`, `keyGate`: one view of one run — xterm and a socket to the session the server holds, typed by the module's own `Said` and `Command`; the module imports `@xterm/xterm/css/xterm.css` itself |
| `kehikot-agent-kit/page/held-output` | `heldOutput`: what a terminal nobody can see does with the program's bytes — holds them, bounded, and writes them at once when shown; `TerminalView` uses it (`onScreen`, `watched`) |
| `kehikot-agent-kit/page/settle-size` | `settleSize`: one resize for a container that is still moving |
| `kehikot-agent-kit/page/told` | `ToldPanel`, `toldText`, `TOLD_NOTHING`: "What this conversation was told", as plain text, drawn with the module's `Button` |
| `kehikot-agent-kit/page/no-conversation` | `NoConversationBar`, `copyText`: the bar while no conversation is connected, in the module's words, with its command to copy |
| `kehikot-agent-kit/page/working-elsewhere` | `workingItem`, `workingPress`, `workingElsewhere`, `WORKING_ELSEWHERE`: the header's signal that another conversation of this place is working ("2 others working", or "2" where narrow), one press to switch to it; protocol 2.197.0's `signal` |
| `kehikot-agent-kit/page/elsewhere` | `ElsewhereQuestion`: the question when a conversation is open in another process, Leave it first, in the module's words |
| `kehikot-agent-kit/page/sessions-core` | `useSessionsCore`, `sameListing`, `sameItems`, `holdsActivity`: the Sessions page's state (the place's list, the views, what opens, what a view says, the feed), the module's rules for a place handed in as `SessionsParts` |
| `kehikot-agent-kit/page/place` | `placeKeys`, `spaceOf`, `samePlace`, `contextSpace`, `readSpace`, `olderKey`: a place filed under its space's instance key at any depth, older keys read as their space; `conversationPlace`, `placeOfConversation`: a conversation's place to and from the protocol's, its whole space path at every depth |
| `kehikot-agent-kit/page/places` | `standing(host, placeKey)`: what the host said, as a place the page holds (`Standing`); `View`, `MOST_VIEWS`: the terminal views it keeps mounted; `noticeLine(placeWords, notice, canvasEpic)`: a notice as the line a panel draws |
| `kehikot-agent-kit/page/context-controls` | React hook for the context panel, Clear confirmation and command feedback. Pass the program name and the local Clear instructions. |
| `kehikot-agent-kit/page/others-here` | `useConversationActions` supplies `viewHeader` with `optionAction`. Handle its presses before switching, forward the whole press and return the promise. Use `sessionClient().rename` and `detachmentFor` with `sessionClient().detach`. Wire `sessionRecords().rename` into dispatch. Inline actions require host and protocol option presses with verified passes. |
| `kehikot-agent-kit/page/conversations` | `hereWords(program, command)`, `connected`, `viewHeader`, `showStep`, `landingStep`, `MARKS`, `ago`: the conversations connected to the space on screen — the bar when there are none, the View menu when there are |
| `kehikot-agent-kit/page/footer` | `footerItems`, `FOOT`, `FooterState`, `FooterWords`, `doorsWords`, `contextLevel`, `clip`, `SAID_MS`, `WORKING`: the footer the host draws for the Sessions page (protocol 2.38.0), the program's words handed in |
| `kehikot-agent-kit/page/sessions-page` | `SessionsPage`: the Sessions page drawn — the cover, the question, the installer, the tile, the views, the context line and the rows — from its state (`page/sessions-page-state`) |
| `kehikot-agent-kit/page/sessions-page-parts` | What an agent module hands its Sessions page (`SessionsPageParts`, `SessionsPageProps`, `PageApi`): its types, rules, words, header, components and server |
| `kehikot-agent-kit/page/sessions-page-state` | `useSessionsPage`: the Sessions page's state beyond its core and what it declares (the header, the footer, each press answered), for the parts a module hands in (`page/sessions-page-parts`) |
| `kehikot-agent-kit/page/sessions-press` | `footerPress`, `headerPress`: what the Sessions page answers a press on its footer and its header, with what the page holds and does handed in |
| `kehikot-agent-kit/page/sessions-rows` | `MovedRow`, `DoorsRow`, `FoldersRow`, `EndedRow`, `InstallFailedRow`, `DisconnectedRow`, `InstallAsk`, `LeftAloneLine`: the rows the Sessions page draws itself where the host draws no footer, with the module's `Button` and `Cover` |
| `kehikot-agent-kit/page/answers` | `answers`, `answerFor`, `stillAnswered`, `elsewhereStep`: the remembered "Open a copy anyway / Leave it" answer |
| `kehikot-agent-kit/page/input` | `typedByPerson`, `promptAfter`: what a person typed, told from what the emulator says by itself |
| `kehikot-agent-kit/record/belong` | `belonging` (`born`, `assign`, `listAt`), `beside`, `isDetached`: where a conversation belongs, written into the place record the module is changing; the module passes its place keys and how it describes a session |
| `kehikot-agent-kit/record/folders` | `folderRules`, `refusedLine`, `sameFolders`: the rules for "Other folders sessions may work in" (no disk root, home, wide or system folder, nor where keys or accounts are kept), on the machine the module describes: its home folder, environment and the agent programs' account folders |
| `kehikot-agent-kit/record/places` | `foldPlaces`, `writtenPlaces`: older place entries found lazily under their space, nothing rewritten; `letGoOf`: a conversation re-filed elsewhere leaves its old place's list, last open and own |
| `kehikot-agent-kit/record/reads` | `RecordReads`, `frozen`, `listedAt`, `currentAt`: the record read once per event, parsed once per version and shared frozen, and the places naming each conversation indexed once per version |
| `kehikot-agent-kit/record/quiet` | `writeWhenChanged`, `HeldWrites`: a file is written only when its bytes change, and once per event however many edits it had |
| `kehikot-agent-kit/record/restart` | `restartOf`, `hadTurn`, `resumeWhen`: one restart state (`turned`, `resumeLine`) |
| `kehikot-agent-kit/serve/top` | `topOf`, `settledTop`: a sub-agent's conversation resolves to its parent, from the lineage a module reads |
| `kehikot-agent-kit/serve/settings` | `agentSettingFields`, `agentSettingsOf`, `agentSettingIssue`: one settings shape and order |
| `kehikot-agent-kit/serve/folder` | `startFolder`, `resumeFolder`, `folderOf`, `inFolders`: a conversation runs in the folder the host sent, and resumes there or is refused in words |
| `kehikot-agent-kit/serve/here` | `answerHere(id, say, port)`, `readSay`, `SAID`: the "here" command — a conversation assigned to the kehikko on screen — with the program's words, where it runs and the record passed in |
| `kehikot-agent-kit/serve/delivery` | `deliveriesOf` groups loops by project. For `deliveryOf` with `durable: true`, return false only before attempting a write. Every accepted write must report submitted or unknown, including on disconnect. |
| `kehikot-agent-kit/run/run-decisions` | `RunDecisions` files questions on settlement. Supply a verified owner for Inbox replies and check session ownership before forwarding chat commands. |
| `kehikot-agent-kit/serve/sockets` | `serveSockets(server, port, log, options)`: the module's session socket on its own server's upgrade event, behind its gate, use `hold` for opening, buffered frames and detach (needs `ws`) |
| `kehikot-agent-kit/serve/host-place` | Ask for a session’s doors and place details with the module id and launch environment. |
| `kehikot-agent-kit/serve/live` | `liveState`: the one live state, from what the program says and what the person did |
| `kehikot-agent-kit/serve/names` | `saidName`, `placeName`, `sessionName`, `inboxLabel`: one conversation name |
| `kehikot-agent-kit/serve/answer-wake` | `asleepState`, `answersQuestion`, `QuestionWakes`: a conversation waiting at its prompt on the question it asked the person is typed into for an answer to it, once per question (Jalez/kehikko#694) |
| `kehikot-agent-kit/serve/between-tools` | `betweenTools`, `BETWEEN_TOOLS_EVERY_MS`: when a session is told its messages and notices between tool calls, not only at its next prompt |
| `kehikot-agent-kit/serve/needs-you` | `activityPlace`, `needsYouDetail`, `needsYouQuestion`: a session that needs the person says its place (its space, at any depth, Root included) and what it waits for |
| `kehikot-agent-kit/serve/sub-spaces` | `subSpacesNote`: the first context names the conversation's sub-spaces by their paths and says that work belonging to one is handed to it (or that a part with none gets a sub-space proposed), at Root and every depth |
| `kehikot-agent-kit/serve/told` | `decisionReply`, `endReply`: what `tell_finished` is answered |
| `kehikot-agent-kit/serve/posting` | `checkPosting`, `judgeAt`, `PostingPort`, `UNCHECKED_SAID`: what a shell command is about to post through `gh` or `git push`, checked by the host for the names of the person's other projects |
| `kehikot-agent-kit/serve/work-queue` | `WorkQueueLookup`, `restartNote`, `unguardedSaid`: the work queue as the host names it, kept where the module says |
| `kehikot-agent-kit/record/turns` | `TurnRecorder`, `saidEntry`, `didLine`, `redact`: a conversation started for a step adds each turn to the step's record (protocol 2.124.0), one summary line per turn, throttled, silent on an older host; `stepRecorder`: that recorder, asking the host through the module's own `hostPlace` and `askHost` |
| `kehikot-agent-kit/record/work-queue` | `keptAt`, `readKeptWorkQueue`: the last work queue found, kept in a file the module names, for the note after a restart |
| `kehikot-agent-kit/run/core` | `CorePort`: the least of a module's port every Runs class drives (its clock, log, runs, a run's state and the record), which `WatchPort` extends |
| `kehikot-agent-kit/run/fence` | `fenced`, `sayable`: only the module's own page opens a session, and a close reason fits in 123 bytes |
| `kehikot-agent-kit/run/place` | `NamedPlace`, `readPlace`, `size`, `placeOf`, `placeName`: a place off the wire, as the record holds it, and its name in the program's lists |
| `kehikot-agent-kit/run/project` | `sameProject`, `movedWord`, `runHome`, `elsewhereOf`, `Elsewhere`, `RecordedPlace`, `Refusal`: a run's project by its id through a rename, and where it runs |
| `kehikot-agent-kit/run/restarts` | `Restarts`, `RestartsPort`, `RestartedRun`, `Listing`: whether the project's folders or the kehikko's doors changed since a session started, a restart on a person's press, and what the program says is running beside it |
| `kehikot-agent-kit/run/rows` | `ActivityRow`, `ACTIVITY_*`, `clip`, `endOf`, `needsYou`: an Inbox row's shape and limits, and whether a turn is news |
| `kehikot-agent-kit/run/pty` | `Pty`, `Spawn`, `Screen`, `Viewer`, `kill`, `Connection`, `Held`: the least of a terminal and a socket the Runs core drives; the module spawns |
| `kehikot-agent-kit/run/held` | `heldNow`, `heldRun`: what a restart of the module would end now, as the host asks before it puts an update in (`GET HELD_PATH`, protocol 2.195.0): the module’s own runs, a view of a background session not counted, busy ones apart |
| `kehikot-agent-kit/run/tool-calls` | `ToolCalls`: when each session last called a tool, for the host (protocol 2.192.0, `sessions.tools`), from the hooks the module already has |
| `kehikot-agent-kit/run/tokens` | `Tokens`, `TokensPort`, `Guards`, `GuardsPort`, `Started`: where the session behind a token was started, its doors and folder, what it was last told, what a host is answered about it (its place, closed, facts), and its guards kept in memory and on disk |
| `kehikot-agent-kit/run/decision-commands` | Address a question by chat code or a host-stamped Inbox reply and list its activity rows. Pass the module id to inboxDecisions and decisionRows. |
| `kehikot-agent-kit/run/decisions` | Read, keep and close a session’s questions by id, with the evidence of each closure |
| `kehikot-agent-kit/run/usage-limits` | `UsageLimits`, `OUT_OF_USAGE_EVENT`: the conversations out of usage and until when, as Inbox rows. Call `met` only on the program's named evidence of a limit; add the event to the manifest, and pass the uncut activity rows through `list`, which keeps limits when the list is full. |
| `kehikot-agent-kit/run/viewers` | `Viewers`, `ViewersPort`, `ViewedRun`, `SHOWING_PAGES`: who has a run on screen, the pages following along and what they show, what a person types and looks at, and putting away the runs that are done, on the module's schedule and record |
| `kehikot-agent-kit/run/watch` | `Watch`, `WatchPort`, `Unviewed`, `Stated`, `ENGAGED_GRACE`: the background watch of what the program has running and what a restart cut off, on the module's schedule, record and transcripts |

## Using it

```json
"kehikot-agent-kit": "git+https://github.com/Jalez/kehikko-agent-kit.git#v0.3.3"
```

An exact tag, always. `bun install --frozen-lockfile` needs no credentials: the lock resolves it by commit
from the public repository. A module's bundle holds it, so a person who installs a release fetches nothing.

`react` and `kehikot-module-protocol` are **peers**: the module's own copies are the ones used. Two copies
of the protocol would be two mailboxes. Both are marked optional, which does not mean the kit works
without them: it keeps an installer from fetching a package of that name from a registry (the protocol is
not on npm).

The oldest protocol this runs on is the lower end of the peer range in `package.json`. The kit's own checks
and typecheck run on exactly that version, and on the newest.

A page component (`page/told`, `page/no-conversation`, `page/elsewhere`, `page/terminal-view`, `page/sessions-rows`, `page/sessions-page`, `page/others-here`) brings its Tailwind classes in `dist/`, which
Tailwind does not scan under `node_modules` unless told: the module's `index.css` has
`@source '../node_modules/kehikot-agent-kit/dist';`. It takes the module's own `Button`.

### Connecting an existing conversation

Use `space-here` with the program’s command prefix to connect a conversation
to the space on screen, including Root. `kehikot-here` is an alias.
`own` makes the conversation the space’s own, `kehikko: <key>` selects a
layout in the conversation’s project, and `off` alone disconnects it.

Modules use `spaceHereSkill(port, prefix, options)` from `serve/skill-templates`
to offer both names from their existing transport template. Apply the same
person-only invocation controls to both names. Pass the prefix to `hereWords(program, prefix)` from `page/conversations`
for the shared footer and its Copy action.

## The copies

`copies.json` lists the agent modules and records two numbers, measured by the protocol's
`kehikot-check-copies`, and what may stay copied, each with its reason:

- `count` (2.153.0): the redundant lines in copy groups — an exact copy's lines times one less than its
  copies, a near copy's (0.85 similar or more) variants but the longest.
- `copied` (2.181.0): the copied lines, with no similarity cutoff — every line in a run of 8 or more
  consecutive lines another module also has, counted once, except at the run's first occurrence.

Both only go down: CI fails a pull request that raises either, and says which one rose. Lowering one
does not excuse raising the other.

## `dist/` is committed

A module installs this package straight from git, nothing builds it there, and Node reads no TypeScript
under `node_modules`; so the repository is the artifact, as
[the protocol's is](https://github.com/Jalez/kehikko-protocol/blob/main/PACKAGING.md). CI fails when
`dist/` is not what `src/` builds. Run `bun run build` and commit both.

## Working on it

```
bun install --frozen-lockfile
bun run typecheck
bun run test        # builds dist/ first, then the checks in test/
```

MIT (LICENSE). Not published to npm.

## Keeping decisions across turns

Give each new question its own UUID at creation and reuse it on retry. Read the session with
`readDecisions(session)` and preserve both returned fields when saving. In a session record edit,
call `keepDecision(entry, question)`. List every `pendingDecisions(entry)` item using
`decisionItem(session, question.id)` for both live and restored sessions. The singular
`decision` mirrors the latest pending question for older readers.

After delivering a person's explicitly addressed answer, call
`closeDecision(entry, id, { kind: 'answered', at, answer })` inside the record edit.
Cancellation names the id and records `{ kind: 'cancelled', at }`. To replace a question, first
keep its successor, then record `{ kind: 'superseded', at, by: successor.id, confirmed: true }`
only on confirmation. These edits return false for a retry or stale target. A prompt, a wake,
an unaddressed `answered(run)` or a null question leaves every pending decision open.
