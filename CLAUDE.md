# kehikot-agent-kit — notes for agents

What Kehikot's agent modules share. README.md says what is in it and how a module uses it, CHANGELOG.md
what each version added. `test/rules.test.ts` holds the rules below that a machine can hold; add to it when
you add a rule, never loosen it to let a file in.

## Behaviour is tested end to end

- What the kit does is tested by end-to-end scenarios against the real agent modules that use it (and the
  protocol's shared conformance in each module's `test/agent-conformance.test.ts`). There are no unit or
  integration tests: new behaviour comes with its scenario.
- `test/` holds only `rules.test.ts`, the checks of the checkout itself, and its preload (`setup.ts`); `dev/bump-check.ts`
  holds what `dev/bump.ts` must never do, against scratch repositories, in CI.
  `dev/input-drive` and `dev/paint-bench` are measurements, run in CI's `budgets` job.

## What may be shared

- Code that is the same in the modules today and has no reason to differ: moved here as it is, with its
  comments, then deleted in the modules. Compare the copies first, and say in the PR what
  differed.
- A difference between the copies is either a program's behaviour (it stays in the module) or drift (fix
  it there, in its own PR, before the move). Never settle one silently by which copy was moved.
- Anything for agents works in all five agent modules, by the same mechanism, never one program's feature.
  A program that cannot do a part says so and reaches the same outcome another way; its own shortcut is
  at most an extra on top.
- A move changes nothing: same routes, same output, same page, same bytes on disk.
- A new agent module starts from this kit, never from a copy of another module.
- A component takes what is the module's (its `Button`, its words) as props, and is written with
  `createElement`, not JSX, so what is shipped imports `react` and nothing under it. Each module's
  `index.css` has `@source` for this package's `dist`.

## The copies, as a number that only goes down

`copies.json` is the one list of the agent modules (`modules`), the most redundant lines they may hold in
copies (`count`), and what may stay copied (`allow`: a body's `hash` or a top-level `name`, each with its
`reason`). The protocol's `kehikot-check-copies` measures it (exact copies of 8+ lines, near copies of
30+ at 0.85). CI fails a pull request that raises `count`; lower it in the PR that removes copies. An
allowance is for a real difference, said in its reason, never to make a number pass.

## Server code may be shared (2026-12-09)

The person lifted the old rule that kept servers, doors and files out of the kit. What may be here now,
when it is the same in every agent module:

- `serve/`: route handlers and MCP door tools (the conversations door, the settings door, the host's
  place answer and its parsers, the session's own door), as functions that take what differs.
- `record/`: the record core, which reads, folds and writes `places.json`, sessions, cut-offs and the
  settings file. It works only at a path the module hands in (built with the protocol's `moduleFile`),
  through `writeWhenChanged` / `HeldWrites`: no change, no write.
- `run/`: the Runs core (live state, wake and resume, the work queue, the Inbox report), driven through
  the module's program port. The module's pty spawns; the kit never does.

The old rule existed because the protocol's checks (`kehikot-check-agent`, `-door-config`, `-addresses`,
`-serving`, `-door`) and the host's `check:storage` skipped `node_modules`. They now follow the package:
the protocol's `sourcesOf(dir, { follow: true })` (2.155.0) and the host's `check:storage` read the `src/`
of every dependency that names the protocol as a peer, which is this package. So a module is judged with
the kit's code in it once it pins that protocol, and this repository's CI runs `check-door-config`,
`check-addresses` and `check-serving` on itself, so a violation fails the PR that adds it.

## What stays in each module

- **A program, a vendor or a module, by name or by id.** No `if (id === …)`, not even in a comment. What
  differs is passed in by the module. (What is shipped, `src/` and `dist/`; `dev/` names the modules it
  opens PRs in.)
- The program adapter: CLI flags and spawn arguments, finding and installing a program, its environment,
  how its doors are handed to it (a config file, `-c` flags, an environment variable), hooks and their
  formats and scripts, transcript and database readers, reading a program's status, skill translation,
  models and modes and the program's own settings fields, what counts as a secret in argv, anything near
  credentials, uninstall lists.
- `manifest.ts`, ids, ports, icons, `intro.json`, notes, `plugin/`, stand-in binaries.
- A running process, a store, or state on disk shared between modules. Each module is its own server,
  running the kit's code in its own process.

## How the code is written

- **No `import.meta.dirname`, or any other way to ask where a file is.** A bundler does not rewrite it, so
  it is this package's folder from source and the module's once bundled. A script stays in the module and
  its path is passed in.
- **Page code (`src/page/`) never imports anything else of this package**, nor anything a browser lacks.
  The module's page imports `kehikot-agent-kit/page/…` only. What both the page and the server use
  (`page/place`, `page/input`) is page code; `record/` and `serve/` are the server's and may import it.
- **Nowhere on the machine but where the module says.** No `process.env`, `homedir()`, `Bun.spawn` or
  `child_process` anywhere. Files are read and written only under `src/record/`, and only at paths the
  module passes in. The host's address comes from the module (the protocol's `startingHost`, read there).
- **One rule at every depth.** A place is its space's instance key (`page/place`); no epic-and-parts or
  kehikko keying, no special case for the root.
- **Everything imported is a peer** (protocol, react, …), marked optional in `peerDependenciesMeta` so it is
  never fetched from a registry. No `dependencies`, no install scripts.
- **The protocol floor** is the lower end of the peer range. The protocol in `devDependencies` is pinned to
  exactly that tag, so using something newer fails here; raise both together, and say so in the CHANGELOG.
  A module asserts that the protocol it pins is in the range: the release order check
  (`protocol-order`) reads only the module's own pin.
- Before server code that `check:agent` looks for (the wake after a restart: `resumeLine`,
  `cutOffByRestart`, `keepsCutOffMark`) moves here, every agent module pins protocol ≥2.155.0, so the check
  follows it into the kit. Code under `check:polling` (a timer) waits until that check follows too.
- Tailwind skips `node_modules`: before the first component moves, each module's `index.css` needs
  `@source` for this package's `dist`.

## Releasing

A version is an annotated `vX.Y.Z` tag on `main`; modules install the tag. Nobody tags by hand.

1. In the PR: bump `version` in `package.json`, add the `## X.Y.Z — <date>` entry at the top of
   CHANGELOG.md with its `Kind:` line, rebuild `dist/`. A CI- or docs-only change bumps nothing.
2. Merge. `ci.yml`'s `tag` job tags the pushed commit when the version is newer than every `v*` tag and its
   entry exists.
3. Then each module takes it in its own PR, with a version of its own. A tag is never moved or deleted.
   `dev/bump.ts` opens those PRs with the login that is already there (no token, no workflow):

   ```
   bun dev/bump.ts v0.1.1 --modules vibe,opencode --note note.md --dry-run   # then without --dry-run
   ```

   The pilots first, the rest after. The note is what a person reads: true of every module named, and
   "Internal: nothing looks or works differently." when that is so. It moves a pin that is there; adopting
   the kit is a PR by hand, and so is a change that is not a fix, or going back. It merges and tags nothing.

A kit release never needs a module restarted at once: a module takes it when it next stops or restarts.
