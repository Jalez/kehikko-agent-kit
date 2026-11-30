# Changelog

One entry per version, newest first. Every entry's first line under its heading is its kind, and the
version follows it (semver; CI checks it). While 0.x: `Kind: breaking` → next minor, `Kind: feature` and
`Kind: fix` → next patch.

The modules install a version by its tag (`#vX.Y.Z`). A tag is never moved or deleted: a module that
does not want a version does not take it.

## 0.1.0 — 2026-11-30

Kind: feature

The first four files, the same in all five agent modules until now but for one program's name in a
comment: `page/frames` (a frame that is owed, drawn without waiting for it), `page/keep-last` (the last
line kept out from under the host's rows), `page/let-go` (a socket let go of before it opens) and
`page/settle-size` (one resize for a container that is still moving). Page code only: no server, nothing
on disk, no session. Runs on protocol 2.42.0 and newer 2.x.
