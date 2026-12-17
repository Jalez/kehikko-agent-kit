import { GUARD_LIMITS, commandsRun } from 'kehikot-module-protocol';
/** How long the host may take over one call: it may ask GitHub which repositories are public. */
const JUDGE_MS = 12_000;
/** `judge`, asked of the host the module names, with the headers its doors ask of a program (the launch secret). */
export const judgeAt = (host, headers, ask = fetch) => async (body) => {
    const origin = host();
    if (!origin)
        return null;
    try {
        const answer = await ask(`${origin}/host/public-text`, { method: 'POST', headers: { 'content-type': 'application/json', ...headers() }, body: JSON.stringify(body), redirect: 'error', signal: AbortSignal.timeout(JUDGE_MS) });
        return { status: answer.status, body: await answer.json().catch(() => null) };
    }
    catch {
        return null;
    }
};
/** A text this command posts that cannot be read before it runs. */
class Unreadable extends Error {
    how;
    constructor(what, how = HOW_TEXT) {
        super(what);
        this.how = how;
    }
}
/** How to post it so that it can be checked: the next command, as it is typed. */
const HOW_TEXT = 'Write the text to a file in one call; in the next, post it with the path written out, one post a call: `gh pr create --title "…" --body-file /full/path/body.md` (the same for `gh pr edit`, `gh pr comment` and `gh issue`; `--notes-file` for `gh release`, `-F body=@/full/path/body.md` for `gh api`).';
const HOW_PUSH = 'Commit first. Then push in a call of its own, one repository a call, with the folder and the branch written out: `git -C /full/path/to/repository push origin branch-name`.';
/** The most text one command is checked for; beyond it, and beyond what one call to the host carries. */
const POST_MOST = 20_000_000;
const CALL_MOST = 900_000;
const CALL_FIELDS = 4_000;
const FIELD_MOST = 300;
const SAID_MOST = 12;
const NEW_FILES_MOST = 500;
/* ------------------------------------------------------------------------ *
 * Reading the command
 * ------------------------------------------------------------------------ */
const baseName = (word) => word.slice(word.lastIndexOf('/') + 1);
/** What may stand before a command in a line: a shell's own words, and programs that only pass it on. */
const BEFORE = ['if', 'then', 'else', 'elif', 'do', 'while', 'until', '!', '{', 'sudo', 'rtk', 'proxy'];
/** A command's words without what only stands before it. */
function plainWords(words) {
    let at = 0;
    while (at < words.length && BEFORE.includes(baseName(words[at])))
        at++;
    if (words[at] === 'xargs')
        at = Math.max(at, words.findIndex((word) => ['gh', 'git'].includes(baseName(word))));
    return words.slice(at);
}
/** The bodies of a command's here-documents, with what ends each and whether its line writes to `file`. */
export function hereDocuments(command) {
    const out = [];
    const lines = command.split(/\r?\n/);
    for (let at = 0; at < lines.length; at++) {
        const opened = lines[at];
        for (const [, dash, single, double, bare] of opened.matchAll(/(?<!<)<<(-?)[ \t]*(?:'([^']+)'|"([^"]+)"|\\?([\w.-]+))/g)) {
            const end = single ?? double ?? bare;
            const from = at + 1;
            let to = from;
            while (to < lines.length && (dash ? lines[to].replace(/^\t+/, '') : lines[to]) !== end)
                to++;
            out.push({ end, body: lines.slice(from, to).join('\n'), opened });
            at = to;
        }
    }
    return out;
}
/** The most folders or values one word is read as; beyond them it is not known. */
const WAYS_MOST = 64;
/** What a word may be with its variables filled in; null when one is not known here. */
function filled(word, at) {
    if (/\$\(|`/.test(word))
        return null;
    let ways = [''];
    for (const [, plain, braced, bare, dollar] of word.matchAll(/([^$]+)|\$\{(\w+)\}|\$(\w+)|(\$)/g)) {
        const name = braced ?? bare;
        const values = plain !== undefined ? [plain] : dollar ? undefined : name === 'PWD' ? (at.folders.includes(null) ? undefined : at.folders) : at.vars.get(name);
        if (!values || ways.length * values.length > WAYS_MOST)
            return null;
        ways = ways.flatMap((way) => values.map((value) => way + value));
    }
    return ways;
}
/** The paths a word may be on this computer; null when that is not known. */
function pathsOf(word, at, home) {
    const out = new Set();
    for (const one of filled(word, at) ?? ['']) {
        const path = one.replace(/^~(?=\/|$)/, home);
        if (!path)
            return null;
        if (!path.startsWith('/') && at.folders.includes(null))
            return null;
        for (const folder of path.startsWith('/') ? [''] : at.folders)
            out.add(folder ? `${folder}/${path}` : path);
    }
    return out.size > WAYS_MOST ? null : [...out];
}
/** Where a line stands after a command: `cd`, and variables set on their own, exported, or by a loop. */
function step({ words: [program, ...rest], env }, at, home) {
    const vars = new Map(at.vars);
    const set = (name, values) => {
        /* Nothing after the `=` is also what a substitution leaves (`T=$(mktemp)`): not known. */
        const known = values.map((value) => (value === '' ? null : filled(value, at)));
        if (!known.length || known.includes(null))
            vars.delete(name);
        else
            vars.set(name, known.flat());
    };
    if (program === undefined)
        for (const [name, value] of Object.entries(env))
            set(name, [value]);
    if (program === 'export')
        for (const [, name, value] of rest.flatMap((one) => [/^(\w+)=([\s\S]*)$/.exec(one) ?? []]))
            if (name)
                set(name, [value]);
    if (program === 'for' && rest[0])
        set(rest[0], rest[1] === 'in' ? rest.slice(2) : ['']);
    if (program === 'read')
        for (const name of rest)
            vars.delete(name);
    if (program !== 'cd')
        return { ...at, vars };
    const to = rest.find((one) => !one.startsWith('-') || one === '-');
    /* To the top of the same repository: the same repository. */
    if (to && /^\$\(git rev-parse --show-toplevel\)$/.test(to))
        return { ...at, vars };
    const paths = to === undefined ? [home] : to === '-' ? null : pathsOf(to, at, home);
    return { ...at, vars, folders: [...new Set([...(paths ?? [null]), ...(at.nested ? at.folders : [])])] };
}
/* ------------------------------------------------------------------------ *
 * gh
 * ------------------------------------------------------------------------ */
/** What posts, of each of `gh`'s subjects. */
const WRITES = ['create', 'new', 'edit', 'comment', 'review', 'close', 'merge', 'reopen'];
/** Flags of `gh` whose value is no text that is posted. */
const REPO_FLAGS = ['-R', '--repo', '--hostname'];
const FILE_FLAGS = ['--body-file', '--notes-file', '--input'];
const FIELD_FLAGS = ['-f', '-F', '--field', '--raw-field'];
/** `owner/name` of a github.com address, through an ssh alias (`github.com-work:`) too. */
export function slugOf(url) {
    const found = /(?:^|[/@])github\.com[^:/]*(?::\d+)?[:/]+([\w.-]+)\/([\w.-]+?)(?:\.git)?\/?$/i.exec(url);
    return found ? `${found[1]}/${found[2]}` : null;
}
/** A command's words with every `--flag=value`, `-fkey=value` and `-XPATCH` in two. */
function apart(words) {
    return words.flatMap((word) => {
        const long = /^(--[a-z][a-z-]*)=([\s\S]*)$/.exec(word);
        if (long)
            return [long[1], long[2]];
        const short = /^(-X)([A-Za-z]+)$/.exec(word) ?? /^(-[a-zA-Z])([^a-zA-Z=-][\s\S]*|[\w[\]]+=[\s\S]*)$/.exec(word);
        return short ? [short[1], short[2]] : [word];
    });
}
const after = (words, ...flags) => {
    const at = words.findIndex((word) => flags.includes(word));
    return at < 0 ? undefined : words[at + 1];
};
/** The repository `gh` takes where it runs; null when it may be more than one. */
async function repoAt(at, port) {
    const found = new Set(await Promise.all(at.folders.map((folder) => (folder === null ? null : repoIn(folder, port)))));
    return found.size === 1 ? [...found][0] : null;
}
/** The repository `gh` takes in a folder: the one it was told is the base, else the only one. */
async function repoIn(folder, port) {
    const said = await port.git(folder, ['config', '--get-regexp', String.raw `^remote\..*\.(url|gh-resolved)$`]);
    if (!said)
        return null;
    const urls = new Map();
    for (const line of said.split('\n')) {
        const read = /^remote\.(.*)\.(url|gh-resolved) (.*)$/.exec(line);
        if (read?.[2] === 'url')
            urls.set(read[1], slugOf(read[3]));
    }
    const based = /^remote\.(.*)\.gh-resolved (.*)$/m.exec(said);
    if (based)
        return based[2] === 'base' ? (urls.get(based[1]) ?? null) : based[2];
    const all = new Set([...urls.values()].map((one) => one?.toLowerCase() ?? null));
    return all.size === 1 ? [...urls.values()][0] : null;
}
/** What `gh api` is asked to write, and where; null when it only reads. */
function apiTarget(words) {
    const method = after(words, '-X', '--method')?.toUpperCase();
    const sends = words.some((word) => FIELD_FLAGS.includes(word) || word === '--input');
    if (method ? ['GET', 'HEAD'].includes(method) : !sends)
        return null;
    const path = words.slice(1).find((word, at) => !word.startsWith('-') && !/^-(?!-silent|-paginate|-slurp|i$|-include|-verbose)/.test(words[at])) ?? '';
    /* A question is sent as a write is: only a mutation changes anything. A query from a file is not looked into first. */
    if (/^\/?graphql$/.test(path))
        return words.some((word) => /\bmutation\b|^query=@/.test(word)) || words.includes('--input') ? { repo: null, here: false } : null;
    const named = /(?:^|\/)repos\/([^/]+)\/([^/?]+)/.exec(path);
    if (!named)
        return { repo: null, here: false };
    return /^[{:]/.test(named[1]) ? { repo: null, here: true } : { repo: `${named[1]}/${named[2]}`, here: false };
}
/** What a `gh` command posts and where, or null when it posts nothing. */
async function ghPost(words, command, at, env, port) {
    const all = apart(words.slice(1));
    const repo = after(all, '-R', '--repo') ?? env.GH_REPO ?? at.vars.get('GH_REPO')?.[0];
    const bare = all.filter((word, i) => !word.startsWith('-') && !REPO_FLAGS.includes(all[i - 1] ?? ''));
    const [subject, verb] = bare;
    let target = repo ? (/^[\w.-]+\/[\w.-]+$/.test(repo) ? repo : slugOf(repo.replace(/^(?=github\.com\/)/, 'https://'))) : null;
    if (subject === 'api') {
        const to = apiTarget(all.slice(all.indexOf('api')));
        if (!to)
            return null;
        target = to.here ? (target ?? (await repoAt(at, port))) : to.repo;
    }
    else if (['pr', 'issue', 'release'].includes(subject ?? '') && WRITES.includes(verb ?? '')) {
        const linked = bare.map((word) => /^https:\/\/(github\.com\/[^/]+\/[^/]+)\/(?:pull|issues|releases)\//.exec(word)?.[1]).find(Boolean);
        target ??= linked ? slugOf(`https://${linked}`) : repo ? null : await repoAt(at, port);
    }
    else
        return null;
    return { target, pieces: await piecesOf(all, subject === 'api', command, at, port) };
}
/** The values of the variables a text names, as far as they are known. */
const valuesIn = (word, at) => [...word.matchAll(/\$\{?(\w+)/g)].flatMap(([, name]) => (at.vars.get(name) ?? []).map((text) => ({ field: `the variable ${name}`, text })));
/** Every word a command posts, each under its flag, and the text of the files it names. */
async function piecesOf(words, api, command, at, port) {
    const pieces = [];
    for (const [i, word] of words.entries()) {
        const flag = words[i - 1] ?? '';
        if (REPO_FLAGS.includes(flag) || (word !== '-' && word.startsWith('-') && !/\s/.test(word)))
            continue;
        const held = api && FIELD_FLAGS.includes(flag) && flag !== '-f' && flag !== '--raw-field' ? /^[^=]+=@([\s\S]+)$/.exec(word)?.[1] : undefined;
        const file = held ?? (FILE_FLAGS.includes(flag) || (!api && flag === '-F') ? word : undefined);
        if (file === undefined)
            pieces.push({ field: flag.startsWith('-') ? `the text of ${flag}` : 'the command', text: word }, ...valuesIn(word, at));
        else
            pieces.push(...(await fileText(file, command, at, port)));
    }
    return pieces;
}
/** The text of a file a command posts: as it is, or as a here-document of the same command writes it (which is checked with them). */
async function fileText(word, command, at, port) {
    const documents = hereDocuments(command);
    if (word === '-') {
        if (documents.length)
            return [];
        throw new Unreadable('the text it reads from a pipe');
    }
    const writes = new RegExp(String.raw `(?:>|\btee(?: -a)?)\s*["']?${word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\w./-])`);
    const written = documents.some(({ opened }) => writes.test(opened));
    const outside = documents.reduce((rest, { body }) => (body ? rest.replace(body, '') : rest), command);
    if (!written && writes.test(outside))
        throw new Unreadable('a file this same command writes');
    const paths = pathsOf(word, at, port.home);
    if (paths === null)
        throw new Unreadable('a file whose path is a variable');
    const texts = await Promise.all(paths.map(async (path) => ({ field: `the file ${baseName(path)}`, text: await port.read(path) })));
    const there = texts.filter((one) => one.text !== null);
    /* Where a subshell ended is not known, so one of the folders having it is enough; of a loop's files, each has to be there. */
    if (!written && (at.nested ? !there.length : there.length < texts.length))
        throw new Unreadable('a file that is not there yet');
    return there;
}
/* ------------------------------------------------------------------------ *
 * git push
 * ------------------------------------------------------------------------ */
const DIFF = ['--unified=0', '--no-color', '--no-ext-diff', '--no-textconv', '--src-prefix=a/', '--dst-prefix=b/'];
/** The lines a unified diff adds, by file, each with its number there; and the files' names. Counted by its hunks. */
export function addedIn(diff, of) {
    const files = new Map();
    let path = '';
    let line = 0;
    let removed = 0;
    let left = 0;
    for (const text of diff.split('\n')) {
        if (left > 0 && text.startsWith('+')) {
            const file = files.get(path);
            file.text.push(text.slice(1));
            file.lines.push(line++);
            left--;
        }
        else if (removed > 0 && text.startsWith('-'))
            removed--;
        else if (text.startsWith('+++ ')) {
            path = text.slice(4).replace(/^b\//, '').replace(/\t$/, '');
            if (!files.has(path))
                files.set(path, { text: [], lines: [] });
        }
        else {
            const hunk = /^@@ -\d+(?:,(\d+))? \+(\d+)(?:,(\d+))? @@/.exec(text);
            if (!hunk)
                continue;
            removed = Number(hunk[1] ?? 1);
            line = Number(hunk[2]);
            left = Number(hunk[3] ?? 1);
        }
    }
    const named = [...files.keys()].filter((one) => one !== '/dev/null');
    return [
        ...(named.length ? [{ field: `the names of files in ${of}`, text: named.join('\n') }] : []),
        ...[...files].filter(([, { text }]) => text.length).map(([file, { text, lines }]) => ({ field: `${file} in ${of}`, text: text.join('\n'), lines })),
    ];
}
function gitWords(words, at, home) {
    let here = at;
    let i = 1;
    while (i < words.length && words[i].startsWith('-')) {
        if (words[i] === '-C')
            here = { ...here, folders: pathsOf(words[i + 1] ?? '', here, home) ?? [null] };
        i += ['-C', '-c', '--git-dir', '--work-tree', '--namespace'].includes(words[i]) ? 2 : 1;
    }
    return { at: here, verb: words[i] ?? '', rest: words.slice(i + 1) };
}
/** What a commit made by the same command would hold: its words, and what is staged or about to be. */
async function committing(commands, command, folder, port) {
    const pieces = [];
    const of = 'what it commits';
    const here = commands.filter(({ at }) => at.folders.includes(folder));
    const diff = async (...args) => {
        const said = await port.git(folder, ['diff', ...DIFF, ...args]);
        if (said === null)
            throw new Unreadable('what it commits', HOW_PUSH);
        pieces.push(...addedIn(said, of));
    };
    for (const { rest, at } of here.filter((one) => one.verb === 'commit')) {
        const words = apart(rest);
        for (const [i, word] of words.entries()) {
            const flag = words[i - 1] ?? '';
            if (flag === '-F' || flag === '--file')
                pieces.push(...(await fileText(word, command, at, port)));
            else if (!word.startsWith('-') || /\s/.test(word))
                pieces.push({ field: 'the commit message', text: word }, ...valuesIn(word, at));
        }
        if (words.some((word) => word === '--all' || /^-[a-zA-Z]*a/.test(word)))
            await diff('HEAD');
    }
    await diff('--cached');
    for (const { rest } of here.filter((one) => one.verb === 'add')) {
        const everything = rest.some((word) => ['-A', '--all', '.'].includes(word));
        /* As git reads them, in the folder it runs in; one behind a variable: everything that could be added. */
        const named = rest.filter((word) => !word.startsWith('-'));
        const only = everything || named.some((word) => /[$`]/.test(word)) ? [] : ['--', ...named];
        await diff('HEAD', ...only);
        const fresh = (await port.git(folder, ['ls-files', '--others', '--exclude-standard', '--full-name', '-z', ...(only.length ? only : ['--', ':/'])]))?.split('\0').filter(Boolean) ?? [];
        if (fresh.length > NEW_FILES_MOST)
            throw new Unreadable('more new files than are read for one command', HOW_PUSH);
        const top = (await port.git(folder, ['rev-parse', '--show-toplevel']))?.trim() ?? folder;
        if (fresh.length)
            pieces.push({ field: `the names of files in ${of}`, text: fresh.join('\n') });
        for (const file of fresh) {
            const text = await port.read(`${top}/${file}`);
            if (text !== null && !text.includes('\0'))
                pieces.push({ field: `${file} in ${of}`, text });
        }
    }
    return pieces;
}
/** Words of `git` after which what is pushed is not what stands here now. */
const MOVES = ['checkout', 'switch', 'merge', 'rebase', 'cherry-pick', 'reset', 'pull', 'tag', 'branch'];
/** The commits a push sends from a folder: what it names, or what is checked out — and what the same command checks out or merges first. */
async function sourcesOf(words, specs, before, at, folder, port) {
    if (words.some((word) => ['--all', '--mirror', '--branches'].includes(word)))
        return ['--branches', '--tags'];
    const there = async (ref) => !ref.startsWith('-') && (await port.git(folder, ['rev-parse', '--verify', '--quiet', `${ref}^{commit}`])) !== null;
    const moved = before.filter((one) => MOVES.includes(one.verb) && one.at.folders.includes(folder)).flatMap((one) => one.rest.flatMap((word) => filled(word, one.at) ?? []));
    const out = new Set();
    for (const spec of specs.length ? specs : ['HEAD']) {
        /* Only where it comes from matters, not what it is called there. */
        const refs = filled(spec.replace(/^\+/, '').replace(/:[^}]*$/, ''), at);
        if (!refs)
            throw new Unreadable('the commits of a branch whose name is a variable', HOW_PUSH);
        for (const from of refs) {
            if (from === '' || from === 'tag')
                continue;
            if (await there(from))
                out.add(from);
            else if (moved.includes(from))
                out.add('HEAD');
            else
                throw new Unreadable('the commits it pushes', HOW_PUSH);
        }
    }
    if (out.size)
        for (const ref of new Set(moved))
            if (await there(ref))
                out.add(ref);
    return [...out];
}
/** What a push sends from a folder: to which repository, and the messages and added lines of the commits that are not there yet. Null when it posts nothing. */
async function pushPost({ rest: words, at }, folder, before, port) {
    const bare = words.filter((word, i) => !word.startsWith('-') && !['-o', '--push-option', '--receive-pack', '--exec', '--repo'].includes(words[i - 1] ?? ''));
    const branch = (await port.git(folder, ['symbolic-ref', '--quiet', '--short', 'HEAD']))?.trim();
    const kept = async (key) => (await port.git(folder, ['config', key]))?.trim();
    const remote = bare[0] ?? (branch && ((await kept(`branch.${branch}.pushRemote`)) || (await kept('remote.pushDefault')) || (await kept(`branch.${branch}.remote`)))) ?? 'origin';
    const url = (await port.git(folder, ['remote', 'get-url', '--push', remote]))?.trim() ?? remote;
    /* Another folder of this computer is nobody else's. */
    if (/^(?:\/|\.|~|file:)/.test(url))
        return null;
    const sources = await sourcesOf(words, bare.slice(1), before, at, folder, port);
    if (!sources.length)
        return null;
    const known = bare[0] !== undefined && url === bare[0] ? '--remotes' : `--remotes=${remote}`;
    const log = await port.git(folder, ['log', '--format=%x00%h%n%B%x01', '-p', ...DIFF, ...sources, '--not', known, '--']);
    if (log === null)
        throw new Unreadable('the commits it pushes', HOW_PUSH);
    const pieces = log.split('\0').slice(1).flatMap((one) => {
        const end = one.indexOf('\x01');
        const [id, ...message] = one.slice(0, end).split('\n');
        return [{ field: `the message of commit ${id}`, text: message.join('\n') }, ...addedIn(one.slice(end + 1), `commit ${id}`)];
    });
    return { target: slugOf(url), pieces };
}
/** What a push sends, from every folder it may run in. */
async function pushPosts(push, before, command, port) {
    if (push.rest.some((word) => ['-n', '--dry-run', '-d', '--delete'].includes(word)))
        return [];
    if (push.at.folders.includes(null))
        throw new Unreadable('the commits of a folder whose path is a variable', HOW_PUSH);
    const posts = [];
    let repositories = 0;
    for (const folder of push.at.folders) {
        if ((await port.git(folder, ['rev-parse', '--git-dir'])) === null)
            continue;
        repositories++;
        const post = await pushPost(push, folder, before, port);
        if (!post)
            continue;
        if (before.some((one) => one.verb === 'commit' && one.at.folders.includes(folder)))
            post.pieces.push(...(await committing(before, command, folder, port)));
        posts.push(post);
    }
    if (!repositories)
        throw new Unreadable('the commits it pushes', HOW_PUSH);
    return posts;
}
/* ------------------------------------------------------------------------ *
 * The whole command
 * ------------------------------------------------------------------------ */
/** Cheap, and wide: whether a command may post at all. A module's hook script asks the same of the raw text. */
export const mayPost = (command) => /\bgh\b[\s\S]*\b(?:pr|issue|release|api)\b|\bgit\b[\s\S]*\bpush\b/.test(command);
/** The same, sure enough to refuse a command too long to be read. */
const surelyPosts = (command) => /\bgh (?:-\S+ \S+ )?(?:(?:pr|issue|release) (?:create|new|edit|comment|review)|api)\b|\bgit (?:-\S+ \S+ )?push\b/.test(command);
/** Every post a command makes. Throws `Unreadable` for a text that cannot be read before it runs. */
async function postsOf(command, cwd, port) {
    const vars = Object.entries({ ...port.vars, HOME: port.home }).filter(([, value]) => value);
    let at = { folders: [cwd], vars: new Map(vars.map(([name, value]) => [name, [value]])), nested: /\(|\b(?:ba|z|da)?sh\b/.test(command) };
    const gits = [];
    const posts = [];
    for (const one of commandsRun(command)) {
        const words = plainWords(one.words);
        const program = baseName(words[0] ?? '');
        if (program === 'gh') {
            const post = await ghPost(words, command, at, one.env, port);
            if (post)
                posts.push(post);
        }
        else if (program === 'git') {
            const git = gitWords(words, one.env.GIT_DIR ? { ...at, folders: [null] } : at, port.home);
            if (git.verb === 'push')
                posts.push(...(await pushPosts(git, gits, command, port)));
            else
                gits.push(git);
        }
        at = step({ ...one, words }, at, port.home);
    }
    /* What a here-document holds may be written to a file, piped or a program's own: each is read as part of every post. */
    const documents = hereDocuments(command).map(({ end, body }) => ({ field: `the here-document ending in ${end}`, text: body }));
    return posts.map((post) => ({ ...post, pieces: [...post.pieces, ...documents] }));
}
/** A post's pieces in calls the host takes, a piece too long for one cut between its lines. */
function* calls(pieces) {
    let call = [];
    let size = 0;
    const fits = (more) => size + more <= CALL_MOST && call.length < CALL_FIELDS;
    for (const piece of pieces) {
        const lines = piece.text.split(/\r\n|\r|\n/);
        for (let from = 0; from < lines.length;) {
            let to = from;
            let length = 0;
            while (to < lines.length && (to === from || length + lines[to].length < CALL_MOST))
                length += lines[to++].length + 1;
            if (!fits(length) && call.length) {
                yield call;
                call = [];
                size = 0;
            }
            call.push({ field: piece.field.slice(0, FIELD_MOST), text: lines.slice(from, to).join('\n'), lines: lines.slice(from, to).map((_, i) => piece.lines?.[from + i] ?? from + i + 1) });
            size += length;
            from = to;
        }
    }
    if (call.length)
        yield call;
}
const named = (body) => {
    const said = body?.named;
    return Array.isArray(said) && said.every((one) => typeof one?.field === 'string' && typeof one.line === 'number') ? said : null;
};
/** Where a post names a project, in words; null when the host did not answer. */
async function judged(post, port) {
    const where = new Set();
    for (const call of calls(post.pieces.filter(({ text }) => text.trim()))) {
        /* Each piece by its place in the call, since two may have one name; the host echoes it back. */
        const answer = await port.judge({ target: post.target, fields: call.map(({ text }, at) => ({ field: String(at), text })) });
        /* A Kehikot from before this route: there is nobody to ask, today or in twenty seconds. */
        if (answer?.status === 404)
            return [];
        const found = answer?.status === 200 ? named(answer.body) : null;
        if (found === null)
            return null;
        for (const { field, line } of found) {
            const piece = call[Number(field)];
            if (piece)
                where.add(`${piece.field}, line ${piece.lines?.[line - 1] ?? line}`);
        }
    }
    return [...where];
}
/** What an agent is told when its post names a project. It says where, and never what: the name would be in one more text. */
export function namesSaid(target, where) {
    const more = where.length - SAID_MOST;
    return [
        `Kehikot stopped this before it was posted: it names another of the person's projects, and ${target ? `${target} is public` : 'where it goes may be public'}.`,
        `Where: ${where.slice(0, SAID_MOST).join('; ')}${more > 0 ? `; and ${more} more` : ''}.`,
        'Say it without the name ("another project", "an npm app"), in a commit too (rewrite it, in a call of its own), and post again. If a name has to stay, ask the person to post it themselves.',
    ].join(' ');
}
/** What an agent is told when what it posts cannot be read before it is posted. */
export const unreadableSaid = (what, how = HOW_TEXT) => `Kehikot stopped this before it was posted: it could not read ${what}, so it could not check it for the names of the person's other projects. ${how}`;
/** What an agent is told when Kehikot did not answer, so nothing was checked. A module's hook script says the same. */
export const UNCHECKED_SAID = "Kehikot did not answer, so this was not posted: it could not be checked for the names of the person's other projects. Kehikot may be restarting; try again in a minute. Everything that posts nothing still runs.";
/** THE RULE: what becomes of a command before it runs. Never throws. */
export async function checkPosting(command, cwd, port) {
    if (!mayPost(command))
        return { action: 'none' };
    if (command.length > GUARD_LIMITS.COMMAND)
        return surelyPosts(command) ? { action: 'refuse', why: unreadableSaid('a command this long') } : { action: 'none' };
    try {
        const posts = await postsOf(command, cwd, port);
        if (!posts.length)
            return { action: 'none' };
        if (posts.reduce((sum, { pieces }) => sum + pieces.reduce((all, { text }) => all + text.length, 0), 0) > POST_MOST)
            return { action: 'refuse', why: unreadableSaid('this much text', 'Post or push it in smaller parts.') };
        for (const post of posts) {
            const where = await judged(post, port);
            if (where === null)
                return { action: 'unknown' };
            if (where.length)
                return { action: 'refuse', why: namesSaid(post.target, where) };
        }
        return { action: 'clear' };
    }
    catch (error) {
        return error instanceof Unreadable ? { action: 'refuse', why: unreadableSaid(error.message, error.how) } : { action: 'unknown' };
    }
}
