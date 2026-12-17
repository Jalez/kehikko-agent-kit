import { defineSteps } from './gherkin.js';
const eq = (got, want, what) => {
    if (JSON.stringify(got) !== JSON.stringify(want))
        throw new Error(`${what}: expected ${JSON.stringify(want)}, got ${JSON.stringify(got)}`);
};
const has = (text, part, what) => {
    if (!text.includes(part))
        throw new Error(`${what}: expected it to say ${JSON.stringify(part)}, it says ${JSON.stringify(text)}`);
};
export function placesSteps() {
    return defineSteps((define) => {
        define('the space {string} whose own conversation is {string}', (w, space, title) => w.personStarts(String(space), String(title)));
        define('Root started a run {string} in {string}', (w, title, space) => w.rootStartsRun(String(space), String(title)));
        define('{string} was connected to {string} from elsewhere', (w, title, space) => w.connectsHere(String(space), String(title)));
        define('an older release left {string} as the last open in {string}', (w, title, space) => w.leftAsLastOpen(String(space), String(title)));
        define('{string} ends its turn done', (w, title) => w.turnEnds(String(title), 'done'));
        define('{string} ends its turn waiting for the person', (w, title) => w.turnEnds(String(title), 'needs-you'));
        define('{string} is working', (w, title) => w.works(String(title)));
        define('the module writes its record', (w) => w.recordWritten());
        define('the person opens {string}', async (w, space) => {
            ;
            w.opened = await w.opens(String(space));
        });
        define('{string} is on screen', (w, title) => eq(w.opened, title, 'what opened'));
        define('{string} lists only {string}', async (w, space, title) => eq(await w.listed(String(space)), [title], `what ${String(space)} lists`));
        define('{string} lists {string} and {string}', async (w, space, a, b) => eq(await w.listed(String(space)), [a, b], `what ${String(space)} lists`));
        define('no Inbox item says {string} has other conversations', async (w, space) => eq((await w.othersItems()).filter((one) => one.label.startsWith(`${String(space)} has`)), [], 'the Inbox items'));
        define('the Inbox says {string}', async (w, words) => {
            const items = await w.othersItems();
            if (!items.some((one) => one.label.startsWith(String(words))))
                throw new Error(`the Inbox items: none says ${JSON.stringify(words)} — ${JSON.stringify(items)}`);
        });
        define('the item names {string} as {string}', async (w, title, doing) => {
            const items = await w.othersItems();
            const detail = items.map((one) => one.detail).join('; ');
            has(detail, `“${String(title)}” · ${String(doing)}`, 'the item');
        });
        define('the person presses Delete beside {string} in {string}', async (w, title, space) => {
            w.answer = await w.deletes(String(space), String(title), false);
        });
        define('they confirm Delete for {string} in {string}', async (w, title, space) => {
            w.answer = await w.deletes(String(space), String(title), true);
        });
        define('they are asked once, with what is lost: {string}', (w, words) => {
            eq(w.answer?.outcome, 'ask', 'what Delete answered');
            has(w.answer.words, String(words), 'the question');
        });
        define('they are told it was deleted', (w) => eq(w.answer?.outcome, 'deleted', 'what Delete answered'));
        define('they are told {string}', (w, words) => has(w.answer?.words ?? '', String(words), 'what they were told'));
        define('Delete is refused: {string}', (w, words) => {
            eq(w.answer?.outcome, 'refused', 'what Delete answered');
            has(w.answer.words, String(words), 'why');
        });
        define('the program no longer has {string}', async (w, title) => eq(await w.programHas(String(title)), false, `whether ${w.program} still has it`));
        define('the program still has {string}', async (w, title) => eq(await w.programHas(String(title)), true, `whether ${w.program} still has it`));
    });
}
