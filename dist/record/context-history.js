import { conversationNotes } from './context-place.js';
import { NOTICE_LIMITS } from 'kehikot-module-protocol';
import { chmodSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
export const EVENTS = ['SessionStart', 'UserPromptSubmit', 'SubagentStart', 'PostToolUse'];
export const FILE_TRIES = 10;
export const FILE_EVERY = 500;
/** How many changes after the last full notes are kept to show. */
export const SAID_CHANGES = 20;
export function readTold(file) {
    return readHistory(() => readFileSync(file, 'utf8'));
}
/** A provider may keep the most recent text in memory until its pending write completes. */
export function readHistory(read) {
    try {
        const said = JSON.parse(read());
        const ids = (list) => (Array.isArray(list) ? list.filter((one) => typeof one === 'string') : null);
        const names = said.names && typeof said.names === 'object' && !Array.isArray(said.names) ? Object.fromEntries(Object.entries(said.names).filter((pair) => typeof pair[1] === 'string')) : undefined;
        return {
            key: typeof said.key === 'string' ? said.key : null,
            /* A record kept before the notes had a version has none: the protocol reads that as the old wording, so the full new notes are said once. */
            ...(typeof said.version === 'number' && Number.isFinite(said.version) ? { version: said.version } : {}),
            modules: ids(said.modules),
            ...(said.absent !== undefined ? { absent: ids(said.absent) } : {}),
            ...(names ? { names } : {}),
            ...(marks(said.kehikkoSkills) ? { kehikkoSkills: marks(said.kehikkoSkills) } : {}),
            /* What each module said to agents, and the versions told (protocol 2.50.0, 2.62.0): kept, or a reworded line or an update is never told. */
            ...(marks(said.lines) ? { lines: marks(said.lines) } : {}),
            ...(typeof said.act === 'boolean' ? { act: said.act } : {}),
            ...(marks(said.versions) ? { versions: marks(said.versions) } : {}),
            ...(typeof said.host === 'string' ? { host: said.host } : {}),
            /* What it was told of the notice board (protocol 2.114.0): kept, or the whole board is said again at every prompt. */
            ...(boardToldOf(said.board) ? { board: boardToldOf(said.board) } : {}),
            ...(saidOf(said.said) ? { said: saidOf(said.said) } : {}),
        };
    }
    catch {
        return null;
    }
}
function marks(raw) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw))
        return null;
    return Object.fromEntries(Object.entries(raw).filter((pair) => typeof pair[1] === 'string').slice(0, 64));
}
/** What a conversation was told of the notice board (the protocol's `BoardTold`): each notice's `rev` by id, the overlaps, the notices it was warned of. Null when none was kept. */
export function boardToldOf(raw) {
    const it = raw;
    if (!it || typeof it !== 'object' || !it.notices || typeof it.notices !== 'object' || Array.isArray(it.notices))
        return null;
    return {
        notices: Object.fromEntries(Object.entries(it.notices).filter((pair) => Number.isInteger(pair[1]))),
        overlaps: Array.isArray(it.overlaps) ? it.overlaps.filter((one) => typeof one === 'string') : [],
        warned: Array.isArray(it.warned) ? it.warned.filter((one) => Number.isInteger(one) && one >= 1).slice(-NOTICE_LIMITS.WARNED) : [],
    };
}
const text = (one) => {
    const it = one;
    return it && typeof it.at === 'number' && typeof it.text === 'string' ? { at: it.at, text: it.text } : null;
};
function saidOf(raw) {
    const it = raw;
    const start = it ? text(it.start) : null;
    if (!start)
        return null;
    return { start, changes: Array.isArray(it.changes) ? it.changes.flatMap((one) => text(one) ?? []).slice(-SAID_CHANGES) : [] };
}
/** What the conversation behind a token was last told, in words, to show the person; null when nothing is kept. */
export function toldWords(file) {
    return readTold(file)?.said ?? null;
}
export function writeTold(file, told) {
    try {
        mkdirSync(dirname(file), { recursive: true, mode: 0o700 });
        chmodSync(dirname(file), 0o700);
        const temporary = `${file}.${process.pid}.tmp`;
        writeFileSync(temporary, JSON.stringify(told), { mode: 0o600 });
        renameSync(temporary, file);
    }
    catch {
        /* Not kept: the next prompt says it again, which is the most that costs. */
    }
}
/** Only the conversation's own notes enter history. A restart warning is delivered once, separately. */
export function deliverContext(input) {
    const { event, notes, file, told, note } = input;
    let text = input.text;
    if (notes.kind === 'start') {
        const catalog = input.catalog();
        if (catalog)
            text = `${text}\n\n${catalog}`;
    }
    const at = Date.now();
    const said = notes.kind === 'start' || !told?.said
        ? { start: { at, text }, changes: [] }
        : { start: told.said.start, changes: [...told.said.changes, { at, text }].slice(-SAID_CHANGES) };
    if (input.current?.() === false)
        return null;
    writeTold(file, { ...notes.told, said });
    return { hookSpecificOutput: { hookEventName: event, additionalContext: note ? `${text}\n\n${note}` : text } };
}
/** Read the history and skill list for this token only, then mark the restart for this same session. */
export function promptNotes(input) {
    const { needs, token } = input;
    const file = needs.toldFile(token);
    const told = readTold(file);
    const kit = needs.kitOf?.(token) ?? null;
    const listed = kit ? input.kitSkills(kit) : null;
    const notes = conversationNotes({ ...input, told, held: () => listed ? input.held(listed) : null });
    const restarted = input.restartedSince(join(dirname(file), 'boot'), needs.boot ?? input.boot);
    return { file, told, listed, notes, restarted };
}
