export const SUMMARY_CHARS = 90;
/** What the person's own words start with in what Kehikot types into a conversation (`typedMessages`): an answer from the Inbox is theirs, a module's report or another session's note (under `⟦…⟧` too) is not. */
export const PERSON_FRAME = '\u27e6Your person via ';
/** Background work a conversation's end cut off. For records without task notifications. */
export function cutOffs(_text) {
    return [];
}
/** Whether the person said something after `after`. There is no transcript to read it from: no. */
export function movedOn(_text, _after, _except = []) {
    return false;
}
/** When the person last said something: not read (see above), so never. Typing in this module's terminal and the conversation going to work say it instead (`engagedAfter` in live.ts). */
export function lastPrompt(_text, _except = []) {
    return Number.NEGATIVE_INFINITY;
}
/** Whether the last turn was still under way. There is no transcript to read it from: no (the `working` mark says it). */
export function midTurn(_text) {
    return false;
}
/** The words for what was cut off: the label's tail, and the detail. */
export function cutOffWords(open) {
    if (open.some((one) => one.kind === 'turn')) {
        return { said: 'its turn was cut off when Kehikot restarted', detail: 'Open it to carry on: it is told what happened when you do, unless “Resume conversations cut off by a restart” is off.' };
    }
    const count = open.reduce((sum, one) => sum + one.tasks, 0);
    const tasks = `${count} background task${count === 1 ? '' : 's'}`;
    return { said: `${tasks} ${count === 1 ? 'was' : 'were'} cut off or failed`, detail: open.map((one) => one.summary).join('; ') };
}
/** A transcript tail can begin or end inside a row. */
export function* rows(text) {
    for (const raw of text.split('\n')) {
        const trimmed = raw.trim();
        if (!trimmed.startsWith('{'))
            continue;
        try {
            yield JSON.parse(trimmed);
        }
        catch {
            /* A tail that began mid-line. */
        }
    }
}
export const timeOf = (row) => typeof row.timestamp === 'string' ? Date.parse(row.timestamp) : NaN;
/** The latest finite timestamp wins. Equal times keep the first prompt. */
export function promptHistory(wordsOf) {
    function lastPromptSaid(text, except = []) {
        let last = null;
        for (const row of rows(text)) {
            const words = wordsOf(row);
            if (!words || except.includes(words))
                continue;
            const at = timeOf(row);
            if (Number.isFinite(at) && (last === null || at > last.at))
                last = { at, words };
        }
        return last;
    }
    function lastPrompt(text, except = []) {
        return lastPromptSaid(text, except)?.at ?? Number.NEGATIVE_INFINITY;
    }
    function movedOn(text, after, except = []) {
        return lastPrompt(text, except) > after;
    }
    return { lastPromptSaid, lastPrompt, movedOn };
}
