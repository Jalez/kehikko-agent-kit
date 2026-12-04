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
| `kehikot-agent-kit/record/turns` | `TurnRecorder`, `saidEntry`, `didLine`, `redact`: a conversation started for a step adds each turn to the step's record (protocol 2.124.0), one summary line per turn, throttled, silent on an older host |

## Using it

```json
"kehikot-agent-kit": "git+https://github.com/Jalez/kehikko-agent-kit.git#v0.2.1"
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
