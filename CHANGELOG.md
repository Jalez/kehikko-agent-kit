# Changelog

One entry per version, newest first. Every entry's first line under its heading is its kind, and the
version follows it (semver; CI checks it). While 0.x: `Kind: breaking` and `Kind: feature` → next minor,
`Kind: fix` → next patch.

The modules install a version by its tag (`#vX.Y.Z`). A tag is never moved or deleted: a module that
does not want a version does not take it.

## 0.41.1 — 2027-01-02

Kind: fix

Go to it opens the conversation that asked the question, including when a
personal chat is already attached. When a space has only a waiting task, the
View menu offers that task without starting a fresh chat.

A task view attaches to the terminal instance and place it looked up. A stale
view cannot reopen the conversation or change where it belongs.

## 0.41.0 — 2027-01-02

Kind: feature

Use `space-here` to connect a conversation to the space on screen, including Root.
`kehikot-here` remains an alias with the same arguments and provider permissions.
Layouts on the same space resolve to one destination. When a named layout is
visible on different spaces, the command asks you to resolve the ambiguity before
changing the conversation. The shared footer and Help use the new command name.

## 0.40.3 — 2026-12-30

Kind: fix

Resume a selected conversation under its new ID even when other conversations are attached to the same space. The other attachments stay in place and the resume does not choose an owner. Verified resumes can require the original space and refuse an unrelated attached destination. A promoted task stays kept when its ID changes.

## 0.40.2 — 2026-12-30

Kind: fix

Open Manage conversations from the header to recover missing history or resolve conflicts. Each row offers its own actions. Detaching from an empty view leaves the remaining conversation for you to resume.

## 0.40.1 — 2026-12-30

Kind: fix

The shared page shows how to resolve competing attachments, missing conversations and stale saved selections even while a terminal is open. You can still choose a conversation explicitly. Refused changes refresh the list and keep the reason visible for retry.

## 0.40.0 — 2026-12-30

Kind: breaking

Requires protocol 2.219.0 or later within 2.x. Existing sessions receive shorter guidance once after upgrading. Turn reminders use the same short wording as the Stop hook. Agent pages accept the tertiary role.

## 0.39.1 — 2026-12-30

Kind: fix

Removing the conversation on screen leaves the chooser open when other conversations remain.
Choose one or start a new conversation. Removing the last one still opens a blank terminal.
If you switch while removal is pending, the conversation you switched to stays open unless it was the one removed.

## 0.39.0 — 2026-12-30

Kind: feature

Agents that pass the starting host and message door to sessionTools use host messaging when the host advertises both tools. Older hosts retain module discovery.

## 0.38.2 — 2026-12-29

Kind: fix

In WebKit, typing capitals in a terminal could leave a copy in the input
field that a later text replacement could send again. The terminal now
prevents the browser from inserting keypresses xterm already handled,
except during composition or when screen reader mode is on.

## 0.38.1 — 2026-12-29

Kind: fix

The shared behaviour scenarios now check inline Edit and Remove controls
and verify that a failed restore cannot bypass a saved question. Once the
turn finishes, disconnect keeps the conversation history. The modules also
share one check for historical rows against each module’s record storage.

## 0.38.0 — 2026-12-29

Kind: feature

On hosts with inline menu actions, Edit names a conversation in Kehikot.
Delete asks before removing that row from this space and keeps the history.
Neither action opens another conversation. Run → Manage conversations
keeps recovery and separate provider deletion review available. Older hosts
continue to support ordinary conversation selection and recovery.

## 0.37.2 — 2026-12-28

Kind: fix

Agent chats no longer show a “Questions for you” section above the terminal.
Pending questions stay in the Inbox, where you can choose an option or type
a reply. Open Run → Manage conversations for attachment choices, recovery,
other conversations and context details. Compact, Clear and copying the
connection command are in Run when available. Terminal output and permission
prompts are unchanged.

## 0.37.1 — 2026-12-28

Kind: fix

Keep and Detach now ask for confirmation inside the module and show errors
there, including when the host blocks browser dialogs. Changing places or
attachments cancels the pending choice. When the current and own conversation
agree on a personal chat with an explicit home, historical tasks at that home
no longer block its restore. Their history and pending questions stay in place.

## 0.37.0 — 2026-12-28

Kind: feature

Saved questions show when they were asked and offer a choice or a written reply.
Each reply stays tied to its question and conversation. When several conversations
claim a space, the chooser identifies the current one. You can disconnect a stale
conversation without deleting its history. Deletion rechecks ownership, and a quiet
terminal stays open while its turn may still be running.

## 0.36.0 — 2026-12-28

Kind: feature

Agent modules can now share session storage, launch, live viewers, restart and deletion
checks, context meters, terminal handling and server setup. The kit also provides shared
skill templates, workspace settings and behaviour fixtures. Modules supply program-specific
hooks and retain control of filesystem access for skill templates.

## 0.35.0 — 2026-12-28

Kind: feature

Share how a conversation that met its agent's usage limit is said in the Inbox, and
until when. Each module decides what counts as a limit and supplies the words.

## 0.34.0 — 2026-12-28

Kind: breaking

Share the Sessions page, ticketed session controls and the checks before starting or
attaching to a conversation. Page adapters now provide conversation rows with activity
and running status. Replacement carries the exact attachments shown for confirmation.

## 0.33.0 — 2026-12-28

Kind: breaking

Requires protocol 2.215.0 for durable delivery. Share project delivery loops, session socket frames
and the handling of questions before and after a run gets its session id.

## 0.32.0 — 2026-12-22
Kind: feature

Share the context panel controls, session door lookup and decision commands.
Inbox replies need the host’s item stamp (protocol 2.214 or later). Older
messages leave questions open. Modules supply their own words, id and launch
environment.

## 0.31.0 — 2026-12-22

Kind: breaking

- Limit each agent module to one attached conversation per project and space, including Root (#1169).
  Concurrent opens share a start. Missing transcripts and ambiguous histories require a choice.
  Replacement checks all confirmed ids and keeps disconnected conversations and their histories.
- Adapters must catch `AttachmentConflict` in record edits, persist start reservations before launching,
  and provide `attached` in listings. Use `attachedIds` for ownership and require a sole match for routing.
  A legacy conversation listed in several spaces without a home has no automatic owner.
- Keep the explicit decision handling introduced in 0.30.0 when adopting this version.

## 0.30.0 — 2026-12-22

Kind: feature

- Keep multiple questions per conversation across prompts, notices, turns and restarts (#63).
  `run/decisions` reads legacy questions and records linked answers, cancellations and confirmed
  replacements. Go to it accepts both old and individually addressed decision rows.
- Modules adopting this release must persist both decision fields and explicitly close by id.
  `Viewers.answered(run)` and null saves no longer dismiss questions. Permission keys still reach
  the program.

## 0.29.1 — 2026-12-18

Kind: fix

- `serve/extras-item`: the item that says a place holds other conversations besides its own is `done`, not
  `attention` (Jalez/kehikko#1113). Keeping several conversations is no decision, so it no longer counts in the
  person's Needs you; it is said once and leaves for Earlier after a day. Its label now says the place's page lists
  them to delete. A module takes it in its own PR.

## 0.29.0 — 2026-12-18

Kind: feature

Four more things the agent modules held as copies, moved here. Each module takes them in its own PR;
nothing a person or an agent sees changes.

- **The conversations connected to the kehikko on screen** (`page/conversations`): the bar when there are none, the View
  menu when there are, what Go to it says back, and a session's state as a mark (`MARKS`, `since`, `ago`). The copies were
  one file but for the program's words: its name and how a command is typed in it, now `hereWords(program, command)`.
  The status-line toggle one module has stays that module's.
- **A place as the page holds it** (`page/places`): `standing(host, placeKey)`, `View`, `MOST_VIEWS`, and
  `noticeLine(placeWords, notice, canvasEpic)`. The copies were one file, but one module typed `Standing.space` as required
  and four as optional. `standing` sets it every time, so required is what is true and the optional was drift: it is
  required here, and no module reads it as possibly absent. How a place is said in words (`placeWords`) and its key stay
  the module's. `standingWords(how, program, now, words)`, the word beside a session opened in a way a person should know,
  was one copy in four modules; the fifth says it differently because it opens a copy of a session, which is behaviour,
  and keeps its own. Where another process has it, what opening a copy means and the word for folders left out are
  passed in.
- **The "here" command** (`serve/here`): `answerHere(id, say, port)`, `readSay` and `SAID`. The copies were one answer
  but for the program's words (its name, a/an, the command's spelling) and two things that are each program's: where
  the conversation runs (asked of the program, then its record, a run that vouched for it, or a folder it claimed and a
  record on this machine), and whether reading a project's id waits. The module passes in where it runs and the record
  it keeps; the words are `HereWords`.
- **The session socket** (`serve/sockets`): `serveSockets(server, port, log, options)` attaches a module's socket to its
  server's upgrade event, leaving every other upgrade alone. The copies were one function but for the program's name
  in the log. The module passes in its name, the path, the gate an upgrade passes, and what holds an open socket. `ws`
  is a peer now, optional like the others: only a module serving the socket loads it.

## 0.28.0 — 2026-12-18

Kind: feature

- **The Gherkin runner holds use cases, held-back scenarios and other worlds** (`behaviour/gherkin`). Three options to
  `runFeatures`, each a test of its own: `useCases: { known, uncovered }` (every scenario names the `@UC-…` use cases it
  covers, each one known; every use case has a scenario or is on the uncovered list, which names only ones without);
  `main` (a scenario tagged `@skip` or `@wip` is never run, and fails the run on main); `worlds` (a feature or scenario
  tagged `@world:<name>` plays in that world). `useCaseProblems` says the first on its own. Each test is told what it plays
  (`ScenarioAbout`: file, world, tags), so a runner can gate or time one world apart. Nothing changes for a module
  that passes none of them.

## 0.27.0 — 2026-12-18

Kind: feature

Four things the agent modules held as copies, moved here as they are. Each module takes them in its
own PR; nothing a person or an agent sees changes.

- **The rules for "Other folders sessions may work in"** (`record/folders`): `folderRules(machine)` gives `folderIssue`,
  `foldersIssue`, `foldersOf`, `refusedFolders` and `extraFolders`; `refusedLine` and `sameFolders` with them. What is the
  machine's comes from the module: `home()`, `env`, and the agent programs' account folders (`accounts`, `moved`), which
  this package does not name. How a folder is handed to a program (`--add-dir`) stays the module's. The copies were one
  file in all five modules, but for a comment in two and the unused `FOLDERS_KEY`, `folderFlags` and `sameFolders` that
  OpenCode had already removed; `FOLDERS_KEY`, unused everywhere, is not carried over.
- **`ToolCalls`** (`run/tool-calls`): when each session last called a tool, for the host (protocol 2.192.0).
- **`keptAt` / `readKeptWorkQueue`** (`record/work-queue`): the last work queue found, kept at a path the module names.
- **`stepRecorder(host, options)`** (`record/turns`): the `TurnRecorder` a module makes for a step's record, asking the
  host through the `hostPlace` and `askHost` the module passes in, with its id.
- The rule that what the kit imports is a peer now leaves out the runtime's own modules (`node:…`), and holds that only
  `record/` imports them, and only `node:fs` and `node:path`.

## 0.26.0 — 2026-12-18

Kind: feature

- **A place opens its one conversation, and never another** (`page/open-step`): `openStep(listing, showing)` is the
  rule every agent module's `decide` had, the copies the same to the byte, with one change: the place's own comes
  first, and the one last open there (`current`) is no longer read. With no own, the most recently active conversation
  a person put there, never a run Kehikot started for the space. `extrasOf(listing)`: the others, newest first.
- **Runs started for a space leave by themselves** (`record/runs`, agreed with Root): a run (`task: true`) is filed at
  its space and listed there, never its own or its last open (`belong.born` and `listAt`); `sweepRuns(record)`, applied
  on every write of the record, takes a run that ended done and idle off every list (`cleared`), lists one woken again
  at its home while it works (`relist`), and takes a run off any `own`/`current` it held. A person's "Make this the
  kehikko's own" on a run marks it `kept`: theirs, and it stays.
- **The other conversations of a place, said in the Inbox** (`serve/extras-item`): `extrasItem(...)` is the module's
  own item for a place that holds conversations besides its own that will not leave by themselves — each by title,
  working / waiting for you / idle, and when it was last active.
- **Delete one of them** (`serve/delete-extra`, `page/others-here`): `deleteExtra(port, asked)` answers what would be
  lost first (`ask`), then takes it off every place and has the program delete its own record where its command line
  can, saying what is left on disk; refused while it works or waits on the person, and for the place's own.
  `OthersHere` is the strip above the terminal with a Delete beside each, which asks once.
- **Gherkin, run end to end** (`behaviour/gherkin`, `behaviour/places-steps`): hand-written `.feature` files are the
  source; `runFeatures({ features, steps, world, runner })` binds cucumber-expression step definitions to their
  sentences and runs each scenario in a world of the module's (its doors, its runs, its stand-in program). It fails
  on a sentence with no definition or more than one, and on a definition no feature uses. `placesSteps()` is the
  shared library for the feature above; the kit has no scenarios of its own.

## 0.25.0 — 2026-12-18

Kind: feature

- **Another conversation here is working, said in the header** (`page/working-elsewhere`, Jalez/kehikko#1083):
  `workingItem(rows, viewing, live, untitled)` declares one run with the protocol's `signal` (2.197.0) while another
  conversation of the place is working — "2 others working", or "2" where the header is narrow — from the list and the live states the
  header already has, so it is there on entering the space and goes when none is. `workingPress` is its press: the most
  recently active working conversation, worked out again at the press; the one on screen stays until then. Pinned too,
  for a host before 2.197.0. The module passes its header items through protocol 2.197.0 or later, or the signal is
  stripped.

## 0.24.0 — 2026-12-17

Kind: feature

- **What a restart would end now** (`run/held`): `heldNow(port)` counts the module's own runs by the protocol's rule
  (`heldOf`, 2.195.0) for the host's `GET /api/kehikot/held`, so an update of the module goes in when none is busy instead
  of when the app restarts. A view of a background session is not counted. Busy: a turn, a question on screen, text typed
  and not sent, background work, a program that is no conversation, or a state not known. A decision that ended a turn
  is in the record and is not busy. Needs protocol 2.195.0.

## 0.23.0 — 2026-12-17

Kind: feature

- **What a command is about to post is checked for the person's other projects** (`serve/posting`): `checkPosting(command,
  cwd, port)` finds what a shell command would make public — `gh` pull requests, issues, releases, comments and
  reviews, `gh api` writes, and the messages and added lines of a `git push` — reads its text (the flags, the files,
  the here-documents) and asks the host to judge it (`POST /host/public-text`, `judgeAt`). A refusal says the field and
  the line, never the name. A file whose text cannot be read before the command runs is refused; a host that does not
  answer is `unknown`, for the module's hook to ask again and then refuse. A host without the route clears everything.
  Every folder and value a loop, a variable or a subshell may give is checked. Not seen: a script that calls `gh`, and
  a text a substitution makes. `Guards.guard` passes on what a hook script says of such a command (`PostingAsked`).
  Nothing of it runs until a module's hook calls it.

## 0.22.0 — 2026-12-17

Kind: feature

- **The Sessions page itself moves into the kit** (`page/sessions-page`): `SessionsPage`, what every agent module's
  `Sessions` (`src/app.tsx`) drew from its state (`page/sessions-page-state`) — the cover and the refused list with
  Try again, the panel of what a conversation was told, the bar while nothing is connected, the install asked for and
  the installer's terminal, the question about a conversation open elsewhere and the line after "Leave it", the tile
  in a small box, the views kept mounted, and the context line and the rows along the bottom (`page/sessions-rows`)
  where the host draws no footer. Written with `createElement`, moved as it is. With 0.16.0–0.21.0, the whole of the
  modules' `Sessions` and `src/view/footer.ts` is the kit's; the modules take it, and delete theirs, in their own PRs.

## 0.21.0 — 2026-12-17

Kind: feature

- **The Sessions page's state beyond its core, and what it declares, move into the kit** (`page/sessions-page-state`):
  `useSessionsPage(props)`, what every agent module's `Sessions` (`src/app.tsx`) kept besides the state core — the
  doors line (asked when the containers change or another conversation comes on screen), the folders line, the
  renamed folder and its restart, the project's switches, the farewell after a disconnect, what the last Compact,
  Clear or Copy came to, the panel of what a conversation was told — and what it declares from it: the header (the
  View menu and the switches) and the footer (`page/footer`), with every press answered (`page/sessions-press`).
  For the parts a module hands in (`page/sessions-page-parts`, 0.20.0). Moved as it is; the page that draws it is
  the next release.

## 0.20.0 — 2026-12-17

Kind: feature

- **What an agent module hands its Sessions page** (`page/sessions-page-parts`), the first half of the page moving into
  the kit: `SessionsPageParts`, beside the core's `SessionsParts` — the module's name and tile mark, its close codes
  beyond the core's (`closed`), its words, its header (`items`, `ids`, and `toggles`, each with its key in the
  project's settings), and its components (`Button`, the protocol's `Cover`, `AgentTile` and `useTileSize`, its
  terminal view and its context line), each read the way React reads a component's props (`Drawn`); its server
  (`PageApi`), and what its `App` hands the page (`SessionsPageProps`). Types only: the page's state and the page
  follow in the next releases.
- What differed between the five copies of `Sessions`, besides the program's name, and where it goes here: one
  module's second project switch (`toggles`, set through `setSetting`; a module whose server sets one switch hands
  in a `setSetting` that sets it), its subscription allowance (`useExtra`), and its doors at an old address
  (`PageApi.doors` answers `moved`); another's conversation that cannot be resumed (`closed.orphaned`). The rest of
  the drift was in comments.
- The kit's tests have a stand-in program to draw the page with (`test/page-fixture.ts`).

## 0.19.0 — 2026-12-17

Kind: feature

- **What the Sessions page answers a press moves into the kit** (`page/sessions-press`): `footerPress` (Copy, Dismiss,
  Compact and Clear, the restarts, Resume, a new conversation, Try again and the install's log) and `headerPress` (the
  View menu — another conversation, a new one, disconnect —, the project's switches, what the conversation was told, and
  making it the place's own). Moved as they are from every agent module's `Sessions` (`src/app.tsx`): what the page holds
  and does is handed in (`FooterPress`, `HeaderPress`), the module's item ids too (`HeaderIds`), and each answer is
  `true` or the sentence a refusal says, word for word.
- What differed between the five copies: one module has two project switches where the others have one (Resume, and
  Status line), with a sentence each when a press says neither yes nor no: `toggles`, each with its `ask`. One module's
  footer offers a new conversation where one cannot be resumed (`FOOT.START_NEW`); a module whose footer never offers it
  is never pressed there, and where it is pressed anyway it is told "There is nothing here that needs a new
  conversation." rather than "That is not something here.". The program's name in "Compact sent: … is compacting the
  conversation." is handed in (`compactSent`).
- The modules take it in their own PRs.
## 0.18.1 — 2026-12-16

Kind: fix

- `page/terminal-view`: a view whose connection was lost (closed with no reason of the server's, a code under 4000:
  the front dropped it, the module or the host restarted, the machine slept) attaches again by itself, after
  250 ms and longer each failed try (at most 5 s). Before, it kept the screen as it was while every key went into a
  queue no socket would ever send: the person could no longer type into the conversation, and the footer said only
  "the connection ended" with Resume, which threw the queued keys away. Now it asks for the session the server
  named (never a new one), empties the emulator before the screen the server sends again, and sends what was
  typed in the gap once, in order, after the opening frame. While it is away it says so over the screen
  (`RECONNECTING`) and tells the page `opening`, not `closed`. A close with the server's own reason (4000 and up)
  is the page's, as before.
- `page/held-output`: `forget()` lets go of what was held for a screen that is gone.

## 0.18.0 — 2026-12-16

Kind: breaking

- `serve/sub-spaces`: `subSpacesNote` names this space's sub-spaces and where their work goes, and no longer repeats the
  general rule (an ordered chain, a small fix stays here, the kehikko-spaces skill): the protocol's `treeLine` says it
  in the same start notes. About 75 tokens fewer at every start. Needs protocol 2.184.0: the floor is raised to it
  (peer `>=2.184.0 <3`, dev pin `#v2.184.0`), since an older protocol's start notes do not carry that rule.

## 0.17.0 — 2026-12-16

Kind: feature

- **The rows the Sessions page draws itself move into the kit** (`page/sessions-rows`), for a host that does not draw
  the module's footer: along the bottom the folder renamed (`MovedRow`), the kehikko's modules changed (`DoorsRow`), the
  folders changed (`FoldersRow`), the session ended (`EndedRow`) and the install that failed (`InstallFailedRow`); above,
  the disconnect (`DisconnectedRow`); and where the terminal would be, the install asked for (`InstallAsk`) and the line
  after "Leave it" (`LeftAloneLine`). Moved as they are from every agent module's `Sessions` (`src/app.tsx`), written
  with `createElement`; the module's `Button` and the protocol's `Cover` are handed in, and the program's name is its
  words. Each says what its footer item says (`page/footer`).
- What differed between the five copies: the program's name (handed in); one module's ended row offers "Start a new
  conversation" where the conversation cannot be resumed (`fresh`), and one says doors at an old address (`moved`), the
  same as their footer items in 0.16.0. Unset, a module draws what it drew. The doors sentence is `doorsWords`: where only
  a module left, the copies began it with a space, which is not drawn.
- The modules take it, and delete their rows, in their own PRs.

## 0.16.0 — 2026-12-16

Kind: feature

- **The Sessions page's footer moves into the kit** (`page/footer`): `footerItems(state, words)`, what every agent
  module's `src/view/footer.ts` declared for the host to draw (protocol 2.38.0) — the conversation on screen, the context
  meter and the model, Compact and Clear, and the rows along the bottom (folder renamed, the kehikko's modules changed,
  the folders changed, the session ended, the install failed, disconnected, nothing connected) — with `FOOT`,
  `FooterState`, `sessionItem`, `contextLevel`, `doorsWords`, `clip`, `STATE_WORDS`, `SAID_MS` and `WORKING`. Moved as it
  is; what differs is handed in as `FooterWords`: the program's name in its sentences (`program`, `runs`), what its
  Compact and Clear do, its command, its sentences while nothing is connected, its marks, and how it says a context
  (`contextWords`, `tokensSaid`, `costSaid`, and `meterWarning` for a meter that warns in other words).
- What differed between the five copies, and where it went:
  - Behaviour, now a part of the state any module may use: a conversation that cannot be resumed offers "Start a new
    conversation" (`ended.fresh`, `FOOT.START_NEW`); doors at an old address are said with the same Restart
    (`doors.moved`, `doorsWords`); a module's own items after the model (`line.extra`, a subscription allowance). A
    module that does not set them draws what it drew.
  - Behaviour, handed in: the program's words; one module's meter warns as "filling up" (`meterWarning`).
  - Drift, a bug fixed: a window that is not known (0) is said as tokens ("Context: 225k tokens") rather than drawn as a
    share of nothing. Three copies had that guard. Of the two that lacked it, one never has a window of 0 (it falls back
    to its model's), so it draws what it drew; the other (whose window is 0 until its program says one) drew an empty
    meter reading "225k / 0", and now says the tokens.
- The modules take it, and delete their copy, in their own PRs.

## 0.15.0 — 2026-12-16

Kind: feature

- **A terminal nobody can see draws nothing** (`page/terminal-view`, `page/held-output`). A session's view parses and
  draws what the program prints only while the person can see it: shown, on a page the host has on screen (`watched`,
  or the new `onScreen`), in the viewport, in a window that is not hidden. Otherwise it holds the output, in order,
  and writes it all at once when it is shown again: nothing is lost, and a catch-up too long for one frame is parsed
  out of sight, so the screen never scrolls through it. Held is bounded (1 MB, then written in one write). The first
  of the program's bytes are always drawn, so the host's cover still comes off a hidden page (`onDrawn`). The host
  hides a page on a kehikko the person left, or in a folded container, with opacity, so before this every one of
  them kept drawing its terminal at full rate (Root measured the page at 66% CPU and WindowServer at 26% with seven
  agents running). Numbers before and after: `dev/paint-bench/bench.ts`, in the PR.
- `onScreen` (optional, default true): whether the host has the page on screen (`useHost().visible`), for a view not
  filed as `watched` (a task's view). The `Sessions` views need nothing new: their `watched` already says it.

## 0.14.1 — 2026-12-16

Kind: fix

- **A moved conversation leaves its old space.** `run/tokens`: `holding(session, place)` now moves the run's `key` to
  the place it was filed under, as well as its `at`. The agent modules list and open a live run at the place its `key`
  names (the sessions door, the per-place list and the page's chooser), so a running conversation moved with
  `set_my_place` was still offered, and opened by itself, in the space it left (Jalez/kehikko-codex#121). Its
  terminal, history and process are untouched: nothing is restarted.

## 0.14.0 — 2026-12-14

Kind: feature

- **The Sessions page's state core moves into the kit** (`page/sessions-core`). `useSessionsCore(input, parts)` is
  what every agent module's `Sessions` held as its own copy: the place's list read (with the kehikko's older
  entries brought across first) and read again, Try again, the views kept mounted and which one each place shows,
  what opens by itself when a place is stood on (its own, the one shown last, or a new one once the canvas
  settles), the answer kept about a conversation another process has open, what each view's socket and its close
  say, the feed of every running session and the notice for a host that does not hold the activity list, and what
  the page says it has on screen. Moved as it is; what differs is handed in: the module's types
  (`SessionsTypes`), its rules for a place and its close codes (`SessionsParts`), its server (`SessionsApi`), and
  `onSaid` for anything more it reads from a view (a program's own meter fields). `sameListing`, `sameItems` and
  `holdsActivity` come with it.
- **The question about a conversation open elsewhere** (`page/elsewhere`): `ElsewhereQuestion`, written with
  `createElement`, with the question and both answers in the module's words.
- Internal: nothing looks or works differently. The page drawn from the core, and its footer, stay in the modules
  until the next release.

## 0.13.0 — 2026-12-14

Kind: feature

- **Copies are held to two numbers.** `copies.json` records `copied` beside `count`: the copied lines, every line
  in a run of 8 or more that another agent module also has, counted once beyond the run's first occurrence, with no
  similarity cutoff (protocol 2.181.0's `kehikot-check-copies`). It starts at today's measure of the five modules'
  `main`, 60,760; `count` stays at 47,868.
- **CI holds both.** A pull request that raises either number, or drops one the base records, fails and names which
  one; lowering one does not pay for raising the other. The kit now needs protocol 2.181.0 or later, the
  first whose `kehikot-check-copies` reads `copied`.

## 0.12.0 — 2026-12-14

Kind: feature

- `run/tokens` (new): the tokens of the Runs core, moved as they are from an agent module's `Runs` (`live.ts`): where
  the session behind a token was started (`issue`, `startedOf`, and `holding`, a run taking the place a host filed it
  under), the doors and folder it was started with (`doorNamesOf`, `kitOf`), what it was last told (`toldOf`,
  `toldFor`), and what a host is answered about it (`placeOf`, `recordedPlace`, `closedFor`, `factsOf`).
  `class Tokens<R, P, L, W, K>` takes the module's port (`TokensPort`, which `extends CorePort`) and the collections
  `Runs` keeps (`TokensShared`: `issued`, `placed`, `unviewed`). A module that keeps a session's start and doors in a
  folder of its own says so with `startedKept`, `doorsKept` and `placeMoved`; one whose program says whether a
  conversation runs, with `runningNow`. `class Guards<R, P, G, A>` (`GuardsPort`) keeps a token's guards in memory
  and on disk where the module says (`guardsFile`, by token, to read or to write), and asks the module's own hook
  (`guarded`).
- `run/restarts` (new): whether the project's other folders or the kehikko's doors changed since a session started
  (`foldersChanged`, `settingsSaved`, `doorsChanged`), a restart on a person's press (`restartIn`, with the module's
  `refuses` and `stops` when it has more to say), and what the program says is running beside a session (`running`,
  from the port's `listing`, and `others`). `class Restarts<R, P, D, A>` takes `RestartsPort` (`extends CorePort`).

## 0.11.0 — 2026-12-14

Kind: feature

- **The host is told when a session moves, instead of asking every minute.** `serve/facts-push` (new): `FactsPush`
  tells the host that the place or facts of one of the module's agent sessions moved (protocol 2.179.0,
  `content.changed` with `topic: 'facts'` and the session's token), so the host reads that session once. `moved(token)`
  wherever a place, branch, worktree, paths or refs may move — start, `set_my_place`/`move_session`, a worktree made,
  a branch switch, a turn's start and end — at most once a second per session (`FACTS_PUSH_EVERY_MS`; the last move
  in a second is told at its end). With a `digest`, a move that changes nothing the host would be answered is
  skipped. `all(tokens)` tells every live session once (the module's start); `ended(token)` tells the last move.
  A push the host does not take is counted (`state().lost`) and never throws; the host's safety net reads every
  session again within ten minutes.
- **A restarted host is told every live session at once.** With `host: { module, live }`, `FactsPush` follows the
  host's news feed (`followNews`, the global `registry` topic) and, when the host started again or its feed missed
  what it could not replay, tells every session `live()` names (`state().reboots`), so the host is back on pushes
  without waiting for a move. A host before 2.179.0 has no feed; nothing is followed. The kit now needs protocol
  2.179.0 or later (`followNews`).

## 0.10.1 — 2026-12-14

Kind: fix

- `serve/sub-spaces`: `STRUCTURE_SKILL` is `kehikko-spaces`, the host's one skill for getting spaces in shape
  (Jalez/kehikko#608, in the host's v0.13.0), which replaced `kehikko-structure-spaces`. The line now says "How to shape
  sub-spaces into an ordered chain to done, link them and hand them out: the kehikko-spaces skill." The old name still
  runs the new skill for now.

## 0.10.0 — 2026-12-14

Kind: feature

- `run/viewers` (new): the viewers of the Runs core, moved as they are from an agent module's `Runs` (`live.ts`):
  putting a viewer on a run and taking it off (`attach`, `look`, `detach`, and the untouched run let go after
  `grace`), its size (`resize`), what a person types into it (`type`, `answered`, `keepDecision`), what a look
  writes (`saw`, `keepLooked`, `lookedAt`, `left`, `opened`), a state's `since` (`entered`), what each framed page
  shows (`show`, `feeds`, `unshow`, `showingIn`, `SHOWING_PAGES`), the pages following along and the notices held
  for them (`subscribe`, `told`, `sighted`), a run following its project's folder (`claim`), and putting away the
  runs that are done (`rest`). `class Viewers<R, P, F, N, S>` takes the module's port (`ViewersPort`, which
  `extends CorePort`) and the collections `Runs` reads elsewhere (`ViewersShared`: `followers`, `activityIs`,
  `held`, `stated`, `showing`, `feeding`, `projects`, `unviewed`), handed in and shared. What differs between the
  programs is the port's: when a run holds what it was started with (`holds`) and is kept though quiet (`keeps`),
  whether a question takes its answer with no Enter (`answersWithoutEnter`), and the optional `typed`, `cleared`,
  `stillTrue`, `whereNow` and `letGo`. No timer: a run's `idle` is now the cancel the port's `schedule` returns,
  not a timer handle. `test/viewers.test.ts` drives it through a fake port.

## 0.9.0 — 2026-12-14

Kind: feature

- `run/core` (new, types only): `CorePort<R, P>`, the members of `WatchPort` that are about the module's runs in
  general and not about watching — `now`, `log`, `schedule`, `runs`, `find`, `changed`, `become`, `read`, `mark`,
  `markAll` — under the same names and signatures, so the classes that come after the watch (viewers, tokens, a run's
  lifecycle) take the same members. `WatchPort<R, P>` now `extends CorePort<R, P>` and keeps the rest as it was;
  nothing is renamed or removed, and every module's port that implements `WatchPort` implements `CorePort` unchanged.
  No code changes: `dist/run/core.js` is empty. `test/watch.test.ts` checks its port satisfies `CorePort`.

## 0.8.0 — 2026-12-14

Kind: feature

- `run/watch` (new): the background watch of the Runs core and what it recovers after a restart, moved as it is from
  an agent module's `Runs` (`live.ts`): asking the program on a clock what every watched project's conversations are
  doing (`watch`, the background sessions nobody has a view of, `Unviewed`), keeping the record's `working` mark with
  it (`markWorking`), finding once per project what a restart cut off and waking it (`know`, `recover`, `recovered`),
  the cut-off background work in the transcripts (`readCutOffs`), and when the person has been in a conversation since
  an Inbox line (`engagedAfter`, `ENGAGED_GRACE`). `class Watch<R, P>` takes the module's port (`WatchPort`: its runs,
  its program, its record, its transcripts, its log and its clock) and the collections its `Runs` reads elsewhere
  (`projects`, `unviewed`, `extras`). The kit holds no timer and reads no file: the module's `schedule` keeps the
  clock, and its port reads the transcript (`stat`, `tail`). Log lines come without the module's prefix; the module's
  `log` adds it. Nothing a person sees changes.
- Its tests are here (`test/watch.test.ts`), the cases the module's restart and cut-off tests drove it through, over
  a fake port.

## 0.7.0 — 2026-12-14

Kind: feature

- `record/belong` (new): where a conversation belongs, written into the place record the module is changing. Moved
  from each agent module's `record.ts`, pure: `belonging({ placeKey, describe })` gives `born`, `assign` and `listAt`
  over the record object; `beside` and `isDetached` with them. The module keeps its file IO (`change`) and its own
  `describe`, which keeps the session fields its record holds. The copies were the same but for `title`: three wrote
  it at birth, two have no such field. `born` writes it only when it is passed, so for those two nothing changes.
- `born`'s `placeless` (new, Jalez/kehikko#827): a conversation started with no place of its own is listed at the
  place it was opened at, and nothing more — no `home`, and not made the place's `own`. Without it, as before.
- Their tests are here (`test/belong.test.ts`), the record tests the modules drove these through.

## 0.6.0 — 2026-12-14

Kind: feature

- `run/` (new): the first pieces of the Runs core, moved as they are from each agent module's `live.ts`, the same code
  in every one (only comments named the program). Nothing a person sees changes; the modules import these and delete
  their copies.
  - `run/fence`: `fenced` (a session socket's handshake, its Origin and Host against the bound port) and `sayable` (a
    close reason cut to 123 bytes on a character boundary).
  - `run/place`: `NamedPlace` (was each module's `record.ts`), `readPlace` (a place off the wire), `size`, `placeOf`
    and `placeName`.
  - `run/project`: `sameProject` (a renamed project, by its id; the module passes in how its disk reads a project's
    id and whether a folder is there), `movedWord`, `runHome`, `Elsewhere`, `elsewhereOf`, `RecordedPlace`, `Refusal`.
  - `run/rows`: `ActivityRow` and its limits, `clip`, `endOf`, `needsYou`.
  - `run/pty`: `Pty`, `Spawn`, `Screen`, `Viewer`, `kill`, `Connection`, `Held`. The module's pty spawns; the kit only
    ends one it was handed.
- Their tests moved with them (`test/run.test.ts`): the fence's, the place's, the renamed project's and the moved
  word's.

## 0.5.0 — 2026-12-14

Kind: feature

- `page/terminal-view` (new): `TerminalView`, `keyGate`, `ENTER_AFTER_MS`, the `Standing` and `Target` types — one
  view of one run, xterm and a socket to the session the module's server holds. Moved from the five agent modules'
  `src/view/terminal-view.tsx`, where it was the same line for line but for what their servers say: a module's
  `Said` and `Command` are now type arguments (`TerminalView<Said, Command>`), and nothing here reads them beyond
  handing them on. The emulator's stylesheet stays the module's import. Its test moved with it.
- `Target` has `{ what: 'watch', session }`, one module's copy only: a conversation the server runs, attached to by its
  id and filed nowhere (that module's `agent.tasks` view). The other modules open that view's conversation at its
  place instead; which of the two is right is the modules' to settle, and until then each asks for what its server
  answers.
- `@xterm/xterm`, `@xterm/addon-fit` and `@xterm/addon-search` are optional peers, as `react` is: every agent
  module's page already has them. The page rule lets `page/terminal-view` alone import them and the protocol's
  `client/find` (`test/rules.test.ts` says why).

## 0.4.0 — 2026-12-13

Kind: feature

- `record/places`: `letGoOf` (new), the old place letting go of a conversation re-filed to another (`bring` with a `from` and
  a `to`, Jalez/kehikko#817): it leaves the old entry's list, `current` and `own`, so its Inbox line, its container and
  its parent's news follow it. Before, `assign` only added the new place, and a conversation open at the old one stayed
  shown there.

## 0.3.13 — 2026-12-10

Kind: fix

- `serve/answer-wake` (new): `asleepState`, `answersQuestion` and `QuestionWakes`, moved from one agent module so the
  rule holds in all of them (Jalez/kehikko#694). A conversation no run holds that waits at its idle prompt on the
  question it asked the person is listed `asleep`, not `asks`, so delivery opens it and types the answer in — once
  per question asked. One asleep longer than a day and kept for its question alone is woken by a word to it alone
  from the person, or once per question from another conversation; never by a module's notice.

## 0.3.12 — 2026-12-10

Kind: fix

- `serve/needs-you`: `activityPlace` says `epic` and `parts` from the session's space alone (`epicPartsOf`),
  never from the parts it picked there. A session in P with A picked was reported with `parts: ['A']` beside
  `space: ['P']`, which a host reading epics and parts took as A, so an idle sub-space looked at work
  (Jalez/kehikko#672). An older place by epic and several parts is now its epic's space with no parts.

## 0.3.11 — 2026-12-09

Kind: feature

- `record/reads`: a module's place record read once per event and parsed once per version (`RecordReads`:
  `event`, `parsed`, `changed`, `parses`; `frozen`), and the places that list a conversation or have it as
  their last open indexed once per version (`listedAt`, `currentAt`). Moved from one module, where it took a
  listing in a project with ~400 conversations from ~650 ms of a held thread to ~10 ms. The other agent
  modules read their whole record once per conversation in the same way and adopt it next.

## 0.3.10 — 2026-12-09

Kind: fix

- `serve/folder`: `inFolders` asks `folderFor` once per conversation, not twice. `folderFor` reads the
  module's record, and in a project with hundreds of spaces a listing names hundreds of conversations.

## 0.3.9 — 2026-12-09

Kind: feature

- `page/told`: `ToldPanel`, `toldText`, `TOLD_NOTHING`, moved from the five modules' `src/view/told.tsx`,
  which were the same file. The module passes its own `Button`, so the page is the same element for element.
  Its tests moved with it.
- `page/no-conversation`: `NoConversationBar`, `copyText`, moved from the five modules' `src/view/bar.tsx`
  (the same file; what differed was the words in each module's `conversations.ts`, now passed in as `words`).
- Both are written with `createElement`, so what is shipped imports `react` and nothing under it. A module
  that takes them adds `@source` for this package's `dist` to its `index.css`.
- `copies.json`: the one list of the agent modules, the most redundant lines they may hold in copies
  (52713, as the protocol's `kehikot-check-copies` counts them once the modules take this version), and
  what may stay copied with a reason (nothing yet). CI fails a pull request that raises the count.
- CLAUDE.md: a new agent module starts from the kit; how a component is written; the copies ratchet.
- `page/place`: the comment on `ROOT_SPACE_SAID` names the protocol the Root fix shipped in, 2.150.1 (it said
  2.149.1).

## 0.3.8 — 2026-12-09

Kind: feature

- `page/place`: `conversationPlace(place)` and `placeOfConversation(said)`, a conversation's place both ways
  between a module's record and the protocol's `ConversationPlace` — what adoption answers in
  `conversations.find` and `conversations.bring`, and what a host sends to `bring` and `start`. The WHOLE space
  path at every depth, so a place below depth 2 is filed and said in its own space, never at its depth-2
  ancestor. The five agent modules each kept a copy, and two dropped the space. No place asked for is Root.
  Root's `space: []` is left unsaid until hosts read protocol 2.147.1: one constant, `ROOT_SPACE_SAID`, flips it.

## 0.3.7 — 2026-12-09

Kind: fix

- `record/quiet`: `writeWhenChanged(files, file, text)` writes a file only when its bytes change, and
  `HeldWrites` holds what a module writes while it handles one event and writes each file once at the end of it,
  again only when its bytes change; `read` answers what was last written, so a read-modify-write stays one. A
  work machine's antivirus scans every file that changes: the agent modules rewrote their place record with
  what it already held, and twice per turn (the working mark, then the state). How a file is read and written
  stays the module's (`TextFiles`). The same in every module.
- `serve/work-queue`: checked, unchanged — `WorkQueueLookup` already writes the kept work queue only when the
  one found changes.

## 0.3.6 — 2026-12-09

Kind: fix

- `page/place`: `placeAnswer(conversation, place)`, a conversation's place as a module answers a host for its
  token (`/api/kehikot/place`): the conversation, the epic and parts, the kehikko's key and the WHOLE space path by
  ids (`space`, protocol 2.89.0, `[]` for Root). The five modules each built this answer by hand and left the space
  out, so a host placed a conversation below depth 2 at its depth-2 ancestor (Jalez/kehikko#566). The same at Root
  and at every depth.

## 0.3.5 — 2026-12-09

Kind: feature

- `serve/sub-spaces`: `subSpacesNote(tree, space, hostDoor)`, the line a conversation is told at its start about
  sub-space-driven work (Jalez/kehikko#579), the same at Root and at every depth: its space's sub-spaces by name
  and path, that work belonging to one goes there (`start_in_space` with its path, or `send_message` to its live
  conversation) while this conversation plans, splits, hands out, reviews and integrates; with none, that parts the
  work needs are proposed as sub-spaces (an ordered chain) with `edit_space`. How to structure them is not repeated
  here: the line points at Kehikot's `kehikko-structure-spaces` skill (`STRUCTURE_SKILL`).
  Pure: the module asks `spaces.tree` (`spaces:read`) and passes the tree in; null with no tree or a gone space.

## 0.3.4 — 2026-12-09

Kind: feature

- `serve/needs-you`: `activityPlace` says Root for a session in Root, the whole project: `space: []` with its
  kehikko, as every space reference spells Root (protocol 2.142.0, Jalez/kehikko#561). Root is a place like
  any other, so the host's Go to it goes there; `NOT_PLACED` is said only for a session with no place at all.
  The protocol's client leaves Root out for a host that has not said it takes it (`activitySetResult.roots`).
- The protocol floor is 2.142.0 (`peerDependencies`), so a module sending Root has the client that holds it
  back from an older host.

## 0.3.3 — 2026-12-08

Kind: feature

For the five agent modules, the same in each (agent-kit#3):

- `serve/folder`: where a conversation runs (protocol 2.117.0, `takes: ['folder']`). A start runs in the
  folder the host sent — the space's worktree — bounded by the check's environment (`GIT_CEILING_DIRECTORIES`),
  or is declined in words; every resume runs in that same folder, checked again, or is refused naming it.
  Never the project instead. The check is passed in (the protocol's `taskFolder`); nothing here reads the disk.
  `inFolders` asks a module's program about each conversation in the folder it ran in, the project being the
  fallback for records from before.
- `serve/live`: the one live state, worked out and never stored, from what the program says now (its
  terminal only when it said nothing) and what the person did: no question before a first turn, working or
  finishing is a turn, seen is on screen now or a question looked at before.
- `serve/settings`: a model name may have spaces and brackets ("Flash 3 (High)"); still never a
  leading dash, a quote or a control character.

## 0.3.2 — 2026-12-08

Kind: fix

`serve/needs-you` (Jalez/kehikko#561): what a session that needs the person says in the Inbox, the same in
every agent module. `activityPlace` is the item's place, always: the space by its whole path (`space`, at any
depth), the epic and depth-2 space an older host reads, and the kehikko. A session in no space sends none.
`needsYouDetail` says what it waits for (the permission's tool and command, or its question) and "not placed
in a space" where that is so; a module that cannot tell says "can’t tell what it’s waiting for", never the
generic "a permission or an answer". `needsYouQuestion` makes that the item's question, answered in the
session, so the Inbox offers Go to it to that session in its place. Nothing in a module changes until it
uses them.

## 0.3.1 — 2026-12-08

Kind: feature

- `serve/between-tools`: messages and notices reach a session during a turn, at its next tool call, in all five
  agent modules by one rule (Jalez/kehikko#558). Between tool calls a session is told what it would be told at a
  prompt, and the host is asked only after it knocked for the session's project (`knocked`) or once a minute
  (`BETWEEN_TOOLS_EVERY_MS`). Which hook runs between tool calls is the module's.

## 0.3.0 — 2026-12-08

Kind: breaking

What the five agent modules did each in their own copy, once, so they behave the same:

- `page/place`: a place is filed under the protocol's instance key (`instanceKey`, 2.133.0): its space's
  ids at any depth, the root included, and the module. No epic and parts, no kehikko: a space three or
  more deep has a conversation of its own, and a kehikko swap keeps it. Every older spelling
  (`kehikko=key:…`, `kehikko=<row>`, `kehikko=-`, several parts picked) is read as the space it maps to
  (`placeKeys(module)`, `spaceOf`, `samePlace`, `contextSpace`, `readSpace`). Adoption compares places
  with `samePlace`, the protocol's `sameSpacePlace`.
- `record/places`: `foldPlaces` finds a record's older entries lazily under their space, every
  conversation they list, the most recently active entry's first; nothing is rewritten or deleted, and
  `writtenPlaces` writes the older entries back as they were.
- `page/answers`: the remembered "Open a copy anyway / Leave it" answer, per project and conversation,
  standing while the same process (pid and start) has the conversation.
- `serve/top`: a sub-agent's conversation resolves to its parent (`topOf`, `settledTop`), the module
  saying a conversation's lineage from its program's metadata.
- `record/restart`: one restart state, `turned` and `resumeLine`, and `hadTurn`, `resumeWhen`.
- `serve/settings`: one settings shape and order (resume, model, the program's own, other folders, the
  protocol's three), `agentSettingsOf`, `agentSettingIssue`.
- `serve/names`: one conversation name (`saidName`, `placeName`, `isPlaceName`, `inboxLabel`), the end of
  the id a program's.
- Moved as they were: `page/input` (what a person typed), `serve/told` (the answers to `tell_finished`),
  `serve/work-queue` (where it is kept is now the module's, passed in).

Breaking: the protocol floor goes from 2.120.0 to 2.133.0, the first with instance keys.

## 0.2.1 — 2026-12-05

Kind: feature

`record/turns`: a conversation started for a step adds each of its turns to that step's record (protocol
2.124.0, `record.add`), the same way in every agent module. `TurnRecorder.turn(conversation, { token, end,
words })` when a turn ends: the person's words as a `said` row (`person: true`), when the module can read
them (`words` may be a reader, called only when the rows are added and only for a conversation with a step), and what the agent's turn came to as a `did` row, said from the `TurnEnd` the module already made for
the Inbox (what the agent declared with `tell_finished`, or how the turn ended). One line each, at most the
protocol's line (`RECORD_LINE`), a few lines under it at most; an address, a folder outside the project and
anything that looks like a secret are left out (`redact`); never a transcript or a tool's output. The step is
what the host's place answer says (`placeOf`), never the module's record alone: no step, no row. Turns that
end within `TURN_GAP_MS` of the last ones are added together, so a burst is one row per kind. A host that
does not answer `record.add` is not asked again for `OLDER_HOST_MS`, and nothing fails; a step or token the
host will not take ends that conversation's rows. The module passes in the host calls (`placeOf`, `add`):
nothing here asks a host itself. The protocol floor is unchanged (2.120.0).

## 0.2.0 — 2026-12-04

Kind: breaking

`page/session-view`: the `agent.tasks` view of protocol 2.121.0, the same way in every agent module.
`sessionOf(search, valid?)` reads which conversation an address asks to show (`?session=<id>`, decoded): any
conversation the module keeps, by its own id, not only a task's; an empty, over-long (`SESSION_MOST`) or
padded id, or one with a control character, is none, and a module may pass its program's own spelling as
`valid`. `onOpenedLand(host, landOn, { gate, notOpened })` answers the host's `opened` when it carries `go`:
it arms the key gate, looks until the conversation is on screen and lands (`landOn` of `page/land-on`,
through the module's view), and says where with `land`, once; not on screen within `LAND_WITHIN_MS` is
`none` in words. It returns a stop. Nothing is typed.

Breaking: the protocol floor goes from 2.42.0 to 2.120.0 (the first with `land` in `onOpened`, whose type
`onOpenedLand` takes). A module on an older protocol stays on 0.1.x until it raises its own pin.

## 0.1.1 — 2026-12-02

Kind: feature

`page/land-on`: Go to it from Kehikot's Inbox (protocol 2.119.0) lands on the question in its conversation,
the same way in every agent module. `landOn(terminal, search, question, { live, cannot })` leaves the screen
on a question drawn now (the foot), or on the last line of a question the agent asked (searched from the
bottom), and otherwise says in the module's words that the conversation is open and the question further
up. `releaseGate()` drops a held key's repeats from the landing until a key is let go, so the key that
pressed Go is never typed into the conversation. Nothing is ever typed. Page code; the protocol floor is
unchanged (2.42.0): it imports nothing.

## 0.1.0 — 2026-11-30

Kind: feature

The first four files, the same in all five agent modules until now but for one program's name in a
comment: `page/frames` (a frame that is owed, drawn without waiting for it), `page/keep-last` (the last
line kept out from under the host's rows), `page/let-go` (a socket let go of before it opens) and
`page/settle-size` (one resize for a container that is still moving). Page code only: no server, nothing
on disk, no session. Runs on protocol 2.42.0 and newer 2.x.
