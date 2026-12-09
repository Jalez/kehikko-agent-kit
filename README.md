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
| `kehikot-agent-kit/page/settle-size` | `settleSize`: one resize for a container that is still moving |
| `kehikot-agent-kit/page/place` | `placeKeys`, `spaceOf`, `samePlace`, `contextSpace`, `readSpace`, `olderKey`: a place filed under its space's instance key at any depth, older keys read as their space; `conversationPlace`, `placeOfConversation`: a conversation's place to and from the protocol's, its whole space path at every depth |
| `kehikot-agent-kit/page/answers` | `answers`, `answerFor`, `stillAnswered`, `elsewhereStep`: the remembered "Open a copy anyway / Leave it" answer |
| `kehikot-agent-kit/page/input` | `typedByPerson`, `promptAfter`: what a person typed, told from what the emulator says by itself |
| `kehikot-agent-kit/record/places` | `foldPlaces`, `writtenPlaces`: older place entries found lazily under their space, nothing rewritten |
| `kehikot-agent-kit/record/quiet` | `writeWhenChanged`, `HeldWrites`: a file is written only when its bytes change, and once per event however many edits it had |
| `kehikot-agent-kit/record/restart` | `restartOf`, `hadTurn`, `resumeWhen`: one restart state (`turned`, `resumeLine`) |
| `kehikot-agent-kit/serve/top` | `topOf`, `settledTop`: a sub-agent's conversation resolves to its parent, from the lineage a module reads |
| `kehikot-agent-kit/serve/settings` | `agentSettingFields`, `agentSettingsOf`, `agentSettingIssue`: one settings shape and order |
| `kehikot-agent-kit/serve/folder` | `startFolder`, `resumeFolder`, `folderOf`, `inFolders`: a conversation runs in the folder the host sent, and resumes there or is refused in words |
| `kehikot-agent-kit/serve/live` | `liveState`: the one live state, from what the program says and what the person did |
| `kehikot-agent-kit/serve/names` | `saidName`, `placeName`, `sessionName`, `inboxLabel`: one conversation name |
| `kehikot-agent-kit/serve/between-tools` | `betweenTools`, `BETWEEN_TOOLS_EVERY_MS`: when a session is told its messages and notices between tool calls, not only at its next prompt |
| `kehikot-agent-kit/serve/needs-you` | `activityPlace`, `needsYouDetail`, `needsYouQuestion`: a session that needs the person says its place (its space, at any depth, Root included) and what it waits for |
| `kehikot-agent-kit/serve/sub-spaces` | `subSpacesNote`: the first context names the conversation's sub-spaces by their paths and says that work belonging to one is handed to it (or that a part with none gets a sub-space proposed), at Root and every depth |
| `kehikot-agent-kit/serve/told` | `decisionReply`, `endReply`: what `tell_finished` is answered |
| `kehikot-agent-kit/serve/work-queue` | `WorkQueueLookup`, `restartNote`, `unguardedSaid`: the work queue as the host names it, kept where the module says |
| `kehikot-agent-kit/record/turns` | `TurnRecorder`, `saidEntry`, `didLine`, `redact`: a conversation started for a step adds each turn to the step's record (protocol 2.124.0), one summary line per turn, throttled, silent on an older host |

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

The oldest protocol this runs on is the lower end of the peer range in `package.json`. The kit's own tests
run on exactly that version, and on the newest.

## `dist/` is committed

A module installs this package straight from git, nothing builds it there, and Node reads no TypeScript
under `node_modules`; so the repository is the artifact, as
[the protocol's is](https://github.com/Jalez/kehikko-protocol/blob/main/PACKAGING.md). CI fails when
`dist/` is not what `src/` builds. Run `bun run build` and commit both.

## Working on it

```
bun install --frozen-lockfile
bun run typecheck
bun run test        # builds dist/ first
```

MIT (LICENSE). Not published to npm.
