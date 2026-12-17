import { type GherkinWorld, type StepDefinition } from './gherkin.js';
/**
 * The shared steps of "One conversation per place" (`behaviour/one-conversation.feature` in each agent module): what
 * a place opens, runs leaving by themselves, the Inbox item about the others, and Delete. The sentences are the
 * person's; what makes each one true is the module's world (`PlacesWorld`), which drives the real module — its doors,
 * its runs, its stand-in program — in a temporary project. Conversations are named by their titles in the sentences,
 * and the world keeps which id each title is.
 *
 * Every sentence here is one every agent module can say: what only some programs can do (delete their own record of a
 * conversation) is a step of that module's own, so no module carries a definition its features never use.
 */
export interface PlacesWorld extends GherkinWorld {
    /** A conversation started at the space by the person and spoken to: the space's own when it has none. */
    personStarts(space: string, title: string): Promise<void>;
    /** A run Root started in the space (`agent.tasks`'s start, through the module's host door). */
    rootStartsRun(space: string, title: string): Promise<void>;
    /** A conversation started elsewhere, connected to the space by typing the module's command in it. */
    connectsHere(space: string, title: string): Promise<void>;
    /** The record as a release before this one left it: the conversation listed at the space as its last open. */
    leftAsLastOpen(space: string, title: string): Promise<void>;
    /** Its turn ends: `done` with nothing more going on, or waiting on the person. */
    turnEnds(title: string, how: 'done' | 'needs-you'): Promise<void>;
    /** It is working. */
    works(title: string): Promise<void>;
    /** The module's record is written once more (anything the module does writes it); what the sweep needs. */
    recordWritten(): Promise<void>;
    /** What opens when the person opens the space, by title ('a new conversation' for none). */
    opens(space: string): Promise<string>;
    /** The titles the space lists, its own first. */
    listed(space: string): Promise<string[]>;
    /** The module's Inbox items about places' other conversations, as it reports them: label and detail. */
    othersItems(): Promise<{
        label: string;
        detail: string;
    }[]>;
    /** Delete pressed beside a conversation of the space, then (when `confirm`) Delete in the question it asked. */
    deletes(space: string, title: string, confirm: boolean): Promise<{
        outcome: string;
        words: string;
    }>;
    /** Whether the program still has its own record of the conversation (its transcript or saved session). */
    programHas(title: string): Promise<boolean>;
    /** The program's name, as the module says it. */
    readonly program: string;
    /** The last answer Delete gave. */
    answer: {
        outcome: string;
        words: string;
    } | null;
}
export declare function placesSteps<W extends PlacesWorld>(): StepDefinition<W>[];
