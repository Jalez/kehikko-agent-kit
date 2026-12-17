/**
 * Hand-written Gherkin, run end to end: the `.feature` files are the source, and step definitions are bound to their
 * sentences. The same runner for every agent module; the kit has no scenarios of its own (Root, 2026-12-18).
 *
 * A module reads its `behaviour/*.feature` files itself and hands their text in, with `bun:test`'s `describe` and
 * `test`, the step definitions (the kit's shared library — `behaviour/places-steps` — and its own), and how to make
 * a world for one scenario: its real doors, its real runs, its stand-in program and a temporary project. So this file
 * reads nothing and imports nothing but its own types.
 *
 * What it understands of Gherkin: `Feature:` and the lines under it, `Background:`, `Scenario:`, `Scenario Outline:`
 * (or `Scenario Template:`) with `Examples:` tables, `@tags`, `# comments`, and `Given / When / Then / And / But / *`.
 * A step's sentence is matched against the definitions' patterns, written as cucumber expressions: `{string}` (in
 * "straight" or “curly” quotes), `{int}` and `{word}`. Exactly one definition must match.
 *
 * CI fails when a sentence has no definition, matches more than one, or when a definition is never used by any
 * feature handed in: two tests of their own say so, by sentence and by pattern.
 */
export type Keyword = 'Given' | 'When' | 'Then' | 'And' | 'But' | '*';
export interface GherkinStep {
    keyword: Keyword;
    text: string;
    line: number;
}
export interface GherkinScenario {
    name: string;
    tags: string[];
    steps: GherkinStep[];
    line: number;
}
export interface GherkinFeature {
    name: string;
    file: string;
    about: string[];
    tags: string[];
    scenarios: GherkinScenario[];
}
/** One `.feature` file read into its scenarios; an outline becomes one scenario per example row. */
export declare function parseFeature(file: string, text: string): GherkinFeature;
/** One step definition: a cucumber expression and what makes it true or checks it. */
export interface StepDefinition<W> {
    pattern: string;
    run: (world: W, ...args: (string | number)[]) => unknown | Promise<unknown>;
}
/** Define steps for a world: `define('the space {string} has a run', (w, name) => …)`. */
export declare function defineSteps<W>(build: (define: (pattern: string, run: StepDefinition<W>['run']) => void) => void): StepDefinition<W>[];
/** The definitions a sentence matches, with its arguments. */
export declare function matching<W>(definitions: readonly StepDefinition<W>[], text: string): {
    definition: StepDefinition<W>;
    args: (string | number)[];
}[];
/** What a world must offer: its own end, and what went wrong behind the scenario (an error a server logged). */
export interface GherkinWorld {
    end(): Promise<void>;
    problems?(): string[] | Promise<string[]>;
}
export interface Runner {
    describe: (name: string, body: () => void) => void;
    test: (name: string, run: () => Promise<void> | void, timeout?: number) => void;
}
/** The sentences with no definition, or more than one, and the definitions no sentence uses. */
export declare function binding<W>(features: readonly GherkinFeature[], definitions: readonly StepDefinition<W>[]): {
    undefined: string[];
    ambiguous: string[];
    unused: string[];
};
/**
 * Every scenario of every feature, one test each, in a world of its own; and the two tests that hold the binding:
 * every sentence has exactly one definition, and every definition is used.
 */
export declare function runFeatures<W extends GherkinWorld>(o: {
    features: readonly {
        file: string;
        text: string;
    }[];
    steps: readonly StepDefinition<W>[];
    world: (scenario: string) => Promise<W>;
    runner: Runner;
    timeout?: number;
}): void;
