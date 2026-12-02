# Changelog

One entry per version, newest first. Every entry's first line under its heading is its kind, and the
version follows it (semver; CI checks it). While 0.x: `Kind: breaking` → next minor, `Kind: feature` and
`Kind: fix` → next patch.

The modules install a version by its tag (`#vX.Y.Z`). A tag is never moved or deleted: a module that
does not want a version does not take it.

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
