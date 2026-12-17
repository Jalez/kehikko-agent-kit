import { afterAll, beforeAll, beforeEach, describe, expect, test } from 'bun:test'
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'

import { UNCHECKED_SAID, addedIn, checkPosting, hereDocuments, judgeAt, mayPost, slugOf, type PostingPort } from '../src/serve/posting.ts'

/* Every name here is invented. Never put a real project's name in this file. */

const NAMES = /quill-harbor|MERIDIAN-X/
let dir = ''
let repo = ''
/** What the stand-in host was asked; it finds `NAMES`, and takes `acme/closed` for private. */
const asked: { target: string | null; fields: { field: string; text: string }[] }[] = []
let host: 'up' | 'down' | 'old' | 'broken' = 'up'

const git = (folder: string, ...args: string[]) => {
  const ran = Bun.spawnSync(['git', '-C', folder, '-c', 'user.name=T', '-c', 'user.email=t@example.com', ...args], { stderr: 'pipe' })
  return ran.exitCode === 0 ? ran.stdout.toString() : null
}
const port: PostingPort = {
  get home() {
    return join(dir, 'home')
  },
  read: async (file) => {
    try {
      return readFileSync(file, 'utf8')
    } catch {
      return null
    }
  },
  vars: { JOB: '/no-such-job' },
  git: async (folder, args) => git(folder, ...args),
  judge: async (body) => {
    asked.push(body)
    if (host === 'down') return null
    if (host !== 'up') return { status: host === 'old' ? 404 : 503, body: { ok: false } }
    const named = body.target === 'acme/closed' ? [] : body.fields.flatMap(({ field, text }) => text.split('\n').flatMap((line, at) => (NAMES.test(line) ? [{ field, line: at + 1 }] : [])))
    return { status: 200, body: { ok: true, named } }
  },
}
const file = (name: string, text: string) => {
  mkdirSync(dirname(join(dir, name)), { recursive: true })
  writeFileSync(join(dir, name), text)
  return join(dir, name)
}
const check = (command: string, cwd: string | null = repo) => checkPosting(command, cwd, port)
/** Where a refusal says the name is. No refusal ever says the name. */
const where = async (command: string, cwd?: string | null) => {
  const said = await check(command, cwd)
  if (said.action !== 'refuse') return said.action
  expect(said.why).not.toMatch(NAMES)
  return /Where: (.*?)\. Say it/.exec(said.why)?.[1] ?? said.why
}

beforeAll(() => {
  dir = realpathSync(mkdtempSync(join(tmpdir(), 'posting-')))
  repo = join(dir, 'app')
  mkdirSync(repo)
  git(repo, 'init', '-q', '-b', 'main')
  git(repo, 'remote', 'add', 'origin', 'https://github.com/acme/our-app.git')
  file('app/a.txt', 'one\ntwo\n')
  git(repo, 'add', '.')
  git(repo, 'commit', '-qm', 'first')
  git(repo, 'update-ref', 'refs/remotes/origin/main', 'HEAD')
})
afterAll(() => rmSync(dir, { recursive: true, force: true }))
beforeEach(() => {
  host = 'up'
  asked.length = 0
  git(repo, 'reset', '-q', '--hard', 'refs/remotes/origin/main')
  git(repo, 'clean', '-fdq')
})

/* The shape of the description that was posted: one command, a here-document, a table with a project in each cell. */
const LEAKED = `cat > /tmp/no-such-body.md <<'EOF'
## What changes
Measured on three projects:
| Project | Plain copy | Clone |
|---|---|---|
| quill-harbor (bun) | 2.0 s | 2.4 s |
| MERIDIAN-X | 3.7 s | 1.5 s |

EOF
gh pr create --title "Guard installs" --body-file /tmp/no-such-body.md`

test('the description that leaked is refused, by its lines and without a name', async () => {
  expect(await where(LEAKED)).toBe('the here-document ending in EOF, line 5; the here-document ending in EOF, line 6')
  expect(asked[0]!.target).toBe('acme/our-app')
  const said = await check(LEAKED)
  expect(said.action === 'refuse' && said.why).toContain('acme/our-app is public')
  expect(await where(LEAKED.replace('gh pr create', 'gh pr create -R acme/closed'))).toBe('clear')
})

describe('what posts', () => {
  test('every spelling of it', async () => {
    const body = file('body.md', 'fine\nseen in quill-harbor\n')
    for (const command of [
      'gh pr create --title "quill-harbor"',
      'gh pr create --title=quill-harbor',
      'gh pr edit 4 -b "for quill-harbor"',
      'gh pr comment 4 --body "for quill-harbor"',
      'gh pr review 4 --approve -b "as quill-harbor"',
      'gh pr close 4 --comment "for quill-harbor"',
      'gh issue create -t x -b "quill-harbor"',
      'gh issue comment 4 -b "quill-harbor"',
      'gh release create v1 --notes "quill-harbor"',
      'gh -R acme/our-app pr create --title quill-harbor',
      'rtk gh pr create --title quill-harbor',
      'rtk proxy gh pr create --title quill-harbor',
      '/opt/homebrew/bin/gh pr create --title quill-harbor',
      'env X=1 gh pr create --title quill-harbor',
      'true && gh pr create --title quill-harbor',
      'if true; then gh pr create --title quill-harbor; fi',
      `bash -c 'gh pr create --title quill-harbor'`,
      `gh pr create --body-file ${body}`,
      `gh pr create -F ${body}`,
      `gh release create v1 --notes-file ${body}`,
      `T=${dir}; gh pr create --body-file "$T/body.md"`,
      `cd ${dir} && gh pr create --body-file body.md`,
      'gh api repos/acme/our-app/issues/1/comments -f body="quill-harbor"',
      'gh api repos/acme/our-app/issues/1/comments -fbody=quill-harbor',
      'gh api -X PATCH repos/acme/our-app/pulls/1 -f body="quill-harbor"',
      'gh api -XPATCH repos/acme/our-app/pulls/1 -f body="quill-harbor"',
      `gh api repos/acme/our-app/issues/1/comments -F body=@${body}`,
      `gh api repos/acme/our-app/issues/1/comments --input ${body}`,
      `gh api graphql -f query='mutation { x(body: "quill-harbor") }'`,
      `gh pr create --body "$(cat <<'EOF'\nsays "hi"\nquill-harbor\nEOF\n)"`,
      `gh pr create --body-file - <<'EOF'\nquill-harbor\nEOF`,
    ])
      expect([command, (await check(command)).action]).toEqual([command, 'refuse'])
  })

  test('and what does not', async () => {
    for (const command of [
      'bun test',
      'gh pr view 4 --json body',
      'gh pr list --search quill-harbor',
      'gh issue view 4',
      'gh api repos/acme/our-app/pulls/1',
      'gh api -X GET search/issues -f q="quill-harbor"',
      `gh api graphql -f query='query { x(q: "quill-harbor") }'`,
      'grep -rn "gh pr create" quill-harbor',
      'git commit -m "quill-harbor"',
      'git push --dry-run',
      'git push origin --delete quill-harbor',
      'git push origin :quill-harbor',
    ])
      expect([command, (await check(command)).action]).toEqual([command, 'none'])
    expect(asked).toEqual([])
  })

  test('a post that names nothing is cleared', async () => {
    expect(await check('gh pr create --title "Faster" --body "It opens faster."')).toEqual({ action: 'clear' })
  })

  test('mayPost is wide, and cheap', () => {
    expect(mayPost('cd x && git -C y push')).toBe(true)
    expect(mayPost('bun test && git status')).toBe(false)
    expect(mayPost('highpr')).toBe(false)
  })
})

describe('where it goes', () => {
  const target = async (command: string, cwd?: string | null) => {
    asked.length = 0
    await check(command, cwd)
    return asked[0]?.target
  }

  test('the flag, the variable, the address, the path, else the folder', async () => {
    expect(await target('gh pr create -t x')).toBe('acme/our-app')
    expect(await target('gh pr create -t x -R acme/other')).toBe('acme/other')
    expect(await target('gh pr create -t x --repo github.com/acme/other')).toBe('acme/other')
    expect(await target('GH_REPO=acme/other gh pr create -t x')).toBe('acme/other')
    expect(await target('export GH_REPO=acme/other; gh pr create -t x')).toBe('acme/other')
    expect(await target('gh pr comment https://github.com/acme/other/pull/4 -b x')).toBe('acme/other')
    expect(await target('gh api repos/acme/other/issues/1/comments -f body=x')).toBe('acme/other')
    expect(await target('gh api repos/{owner}/{repo}/issues/1/comments -f body=x')).toBe('acme/our-app')
    expect(await target(`cd ${repo} && gh pr create -t x`, dir)).toBe('acme/our-app')
  })

  test('what cannot be told is null: another host, two remotes, no repository, a folder behind a variable', async () => {
    expect(await target('gh pr create -t x -R git.example.com/acme/other')).toBeNull()
    expect(await target('gh api user/repos -f name=x')).toBeNull()
    expect(await target('gh pr create -t x', dir)).toBeNull()
    expect(await target('cd "$ELSEWHERE" && gh pr create -t x')).toBeNull()
    git(repo, 'remote', 'add', 'upstream', 'git@github.com:big/our-app.git')
    expect(await target('gh pr create -t x')).toBeNull()
    git(repo, 'config', 'remote.upstream.gh-resolved', 'base')
    expect(await target('gh pr create -t x')).toBe('big/our-app')
    git(repo, 'remote', 'remove', 'upstream')
  })

  test('an address is read through an ssh alias, and only of github.com', () => {
    expect(slugOf('git@github.com-work:acme/our-app.git')).toBe('acme/our-app')
    expect(slugOf('https://gitlab.com/acme/our-app.git')).toBeNull()
  })
})

describe('a file that cannot be read before the command runs is refused, with what to do', () => {
  test('a variable, a file made by the same command, one that is not there, a pipe', async () => {
    const body = file('body.md', 'fine\n')
    for (const [command, what] of [
      ['gh pr create --body-file "$BODY"', 'path is a variable'],
      ['T=$(mktemp); gh pr create --body-file "$T/b.md"', 'path is a variable'],
      ['for b in $(ls); do gh pr create --body-file "/tmp/$b"; done', 'path is a variable'],
      ['for b in body no-such-body; do gh pr create --body-file "../$b.md"; done', 'not there yet'],
      [`sed s/a/b/ x > ${body} && gh pr create --body-file ${body}`, 'this same command writes'],
      ['gh pr create --body-file /tmp/no-such-file.md', 'not there yet'],
      ['echo hi | gh pr create --body-file -', 'from a pipe'],
    ] as const) {
      const said = await where(command)
      expect([command, said.includes(what), said.includes('--body-file /full/path/body.md')]).toEqual([command, true, true])
    }
    expect(asked).toEqual([])
  })

  test('a command too long to read is refused only when it posts', async () => {
    const long = 'x'.repeat(70_000)
    expect((await check(`gh pr create --body "${long}"`)).action).toBe('refuse')
    expect((await check(`echo "${long} gh and a pr, git and a push"`)).action).toBe('none')
  })
})

describe('every way a line may run is checked', () => {
  test('variables of the environment, a loop, and a text that is a variable', async () => {
    file('b1.md', 'fine\n')
    file('b2.md', 'quill-harbor\n')
    const run = (command: string) => checkPosting(command, repo, { ...port, vars: { JOB: dir } })
    expect((await run('gh pr create --body-file $JOB/b2.md')).action).toBe('refuse')
    expect((await run('gh pr create --body-file "${JOB}/b1.md"')).action).toBe('clear')
    expect((await run('for b in b1 b2; do gh pr create --body-file "$JOB/$b.md"; done')).action).toBe('refuse')
    expect((await run('for b in b1; do gh pr create --body-file "$JOB/$b.md"; done')).action).toBe('clear')
    expect(await where('T="for quill-harbor"; gh pr create -t "$T"')).toBe('the variable T, line 1')
  })

  test('a cd in a subshell may not hold after it: both folders are looked at', async () => {
    const other = join(dir, 'other')
    git(dir, 'clone', '-q', repo, other)
    git(other, 'remote', 'set-url', 'origin', 'https://github.com/acme/other.git')
    git(repo, 'commit', '-q', '--allow-empty', '-m', 'quill-harbor')
    expect((await check('(cd ../other && git status); git push')).action).toBe('refuse')
    expect((await check('cd ../other && git push')).action).toBe('clear')
    expect((await check('for d in app other; do (cd ../$d && git push); done')).action).toBe('refuse')
    asked.length = 0
    await check('(cd ../other && gh pr create -t x)')
    expect(asked[0]!.target).toBeNull()
    rmSync(other, { recursive: true })
  })
})

test('what a refusal says to do is then cleared', async () => {
  const body = file('body.md', 'fine\n')
  for (const command of [`gh pr create --title "Faster" --body-file ${body}`, `gh release create v1 --notes-file ${body}`, `gh api repos/acme/our-app/issues/1/comments -F body=@${body}`, `git -C ${repo} push origin main`]) expect([command, (await check(command, '/')).action]).toEqual([command, 'clear'])
})

describe('git push', () => {
  test('a branch the same command checks out, merges or makes is what is pushed', async () => {
    git(repo, 'checkout', '-q', '-b', 'named')
    git(repo, 'commit', '-q', '--allow-empty', '-m', 'quill-harbor')
    git(repo, 'checkout', '-q', 'main')
    expect((await check('git push')).action).toBe('clear')
    for (const command of ['git checkout named && git push', 'git merge named && git push', 'git checkout -b fresh named && git push -u origin fresh', 'B=named; git push origin $B', 'git push origin named:$ANY', 'git push origin +named']) expect([command, (await check(command)).action]).toEqual([command, 'refuse'])
    expect((await check('git checkout -b fresh && git push -u origin fresh')).action).toBe('clear')
    const said = await where('git push origin "$B"')
    expect(said).toContain('name is a variable')
    expect(said).toContain('`git -C /full/path/to/repository push origin branch-name`')
    expect(said).not.toContain('--body-file')
    git(repo, 'branch', '-qD', 'named')
  })

  const commit = (message: string, files: Record<string, string> = {}) => {
    for (const [name, text] of Object.entries(files)) file(`app/${name}`, text)
    git(repo, 'add', '-A')
    git(repo, 'commit', '-q', '--allow-empty', '-m', message)
    return git(repo, 'rev-parse', '--short', 'HEAD')!.trim()
  }

  test('the messages and added lines of the commits that are not there yet, with their line in the file', async () => {
    const one = commit('fix: a thing\n\nSeen in quill-harbor.', { 'a.txt': 'one\ntwo\nthree\nMERIDIAN-X\n' })
    const two = commit('next', { 'quill-harbor.md': 'x\n' })
    expect((await where('git push -u origin HEAD')).split('; ').sort()).toEqual([`a.txt in commit ${one}, line 4`, `the message of commit ${one}, line 3`, `the names of files in commit ${two}, line 1`])
    expect(asked[0]!.target).toBe('acme/our-app')
    for (const command of ['git push', `cd ${dir} && git -C app push`, 'git push origin HEAD:refs/heads/x', 'git push --force-with-lease origin main', 'git push --all', 'rtk git push']) expect([command, (await check(command)).action]).toEqual([command, 'refuse'])
  })

  test('what is already there, and what is taken away, is not looked at', async () => {
    commit('names quill-harbor', { 'b.txt': 'MERIDIAN-X\n' })
    git(repo, 'update-ref', 'refs/remotes/origin/main', 'HEAD')
    commit('clean', { 'b.txt': 'gone\n' })
    expect(await where('git push')).toBe('clear')
    git(repo, 'update-ref', 'refs/remotes/origin/main', 'HEAD~2')
  })

  test('another folder of this computer is no post; a remote that is not github.com is taken as public', async () => {
    commit('quill-harbor')
    expect((await check(`git push ${dir}/copy.git main`)).action).toBe('none')
    expect((await check('git push https://git.example.com/acme/x.git main')).action).toBe('refuse')
    expect(asked[0]!.target).toBeNull()
    expect((await check('git push git@github.com:acme/closed.git main')).action).toBe('clear')
  })

  test('a commit made by the same command: its message, what is staged and what it adds', async () => {
    file('app/new.txt', 'a\nquill-harbor\n')
    file('app/a.txt', 'one\nMERIDIAN-X\n')
    expect(await where('git add -A && git commit -m "for quill-harbor" && git push')).toBe('the commit message, line 1; a.txt in what it commits, line 2; new.txt in what it commits, line 2')
    expect(await where('git add a.txt && git commit -m x && git push')).toBe('a.txt in what it commits, line 2')
    expect(await where('git commit -am x && git push')).toBe('a.txt in what it commits, line 2')
    /* Changed, and not part of it. */
    expect(await where('git commit -m x && git push')).toBe('clear')
    expect(await where(`git commit -F - <<'EOF' && git push\nfor quill-harbor\nEOF`)).toBe('the here-document ending in EOF, line 1')
  })

  test('commits that cannot be found are refused, not passed', async () => {
    for (const command of ['git push origin no-such-branch', 'cd "$X" && git push']) expect([command, (await check(command)).action]).toEqual([command, 'refuse'])
  })
})

describe('the host', () => {
  test('no answer, or one that is not its answer, is unknown: never clear', async () => {
    for (const how of ['down', 'broken'] as const) {
      host = how
      expect(await check('gh pr create -t x')).toEqual({ action: 'unknown' })
    }
    const throws: PostingPort = { ...port, home: '', judge: () => Promise.reject(new Error('quill-harbor')) }
    expect(await checkPosting('gh pr create -t x', repo, throws)).toEqual({ action: 'unknown' })
    expect(UNCHECKED_SAID).toContain('was not posted')
  })

  test('a Kehikot from before the check has nothing to ask', async () => {
    host = 'old'
    expect(await check('gh pr create -t quill-harbor')).toEqual({ action: 'clear' })
  })

  test('is asked where the module says, with its headers; no host, no answer and no JSON are no clearance', async () => {
    const heard: { url: string; init: RequestInit }[] = []
    const answering = (how: () => Response) => (async (url: string, init: RequestInit) => (heard.push({ url, init }), how())) as unknown as typeof fetch
    const body = { target: null, fields: [{ field: '0', text: 'x' }] }
    const at = (how: () => Response, host: string | null = 'http://127.0.0.1:4') => judgeAt(() => host, () => ({ authorization: 'Bearer k' }), answering(how))(body)
    expect(await at(() => Response.json({ ok: true, named: [] }))).toEqual({ status: 200, body: { ok: true, named: [] } })
    expect(heard[0]).toMatchObject({ url: 'http://127.0.0.1:4/host/public-text', init: { method: 'POST', redirect: 'error', body: JSON.stringify(body), headers: { 'content-type': 'application/json', authorization: 'Bearer k' } } })
    expect(await at(() => new Response('<p>'))).toEqual({ status: 200, body: null })
    expect(await at(() => { throw new Error('refused') })).toBeNull()
    heard.length = 0
    expect(await at(() => Response.json({}), null)).toBeNull()
    expect(heard).toEqual([])
  })

  test('a long text goes in parts, and a line keeps its number', async () => {
    const lines = Array.from({ length: 30_000 }, (_, at) => (at === 29_998 ? 'in quill-harbor' : 'x'.repeat(60)))
    expect(await where(`gh pr create --body-file ${file('long.md', lines.join('\n'))}`)).toBe('the file long.md, line 29999')
    expect(asked.length).toBeGreaterThan(1)
    for (const { fields } of asked) expect(fields.reduce((sum, { text }) => sum + text.length, 0)).toBeLessThanOrEqual(1_000_000)
  })
})

test('here-documents: quoted, bare, with tabs, two on a line, and no here-string', () => {
  expect(hereDocuments("cat <<'A' <<B\none\nA\ntwo\nB\nrest").map(({ end, body }) => [end, body])).toEqual([['A', 'one'], ['B', 'two']])
  expect(hereDocuments('cat <<-"END OF"\n\tx\n\tEND OF').map(({ body }) => body)).toEqual(['\tx'])
  expect(hereDocuments('cat <<<word')).toEqual([])
})

test('the added lines of a diff, by its hunks', () => {
  expect(addedIn('--- a/x\n+++ b/x\n@@ -1 +1,2 @@\n-old\n+new\n++++ b/y\n', 'commit c')).toEqual([
    { field: 'the names of files in commit c', text: 'x' },
    { field: 'x in commit c', text: 'new\n+++ b/y', lines: [1, 2] },
  ])
})
