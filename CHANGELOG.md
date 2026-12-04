# Changelog

One entry per version, newest first. Every entry's first line under its heading is its kind, and the
version follows it (semver; CI checks it). While 0.x: `Kind: breaking` → next minor, `Kind: feature` and
`Kind: fix` → next patch.

The modules install a version by its tag (`#vX.Y.Z`). A tag is never moved or deleted: a module that
does not want a version does not take it.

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
