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
 *
 * Three options, each a test of its own when given:
 * - `useCases`: every scenario names the use cases it covers as `@UC-…` tags, each one known; every known use case
 *   has a scenario, or is on the `uncovered` list, which names only use cases that have none (the caller holds it
 *   to only shrinking).
 * - `main`: a scenario tagged `@skip` or `@wip` is not run anywhere, and fails the run on main.
 * - `worlds`: a feature or scenario tagged `@world:<name>` is played in that world instead of `world`.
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
/** What a scenario's test is about: its feature's file, its world (`@world:<name>`, or null for the default) and tags. */
export interface ScenarioAbout {
    file: string;
    world: string | null;
    tags: readonly string[];
}
export interface Runner {
    describe: (name: string, body: () => void) => void;
    /** `about` says which scenario a test plays, so a runner can gate or time one world apart (a browser tier). */
    test: (name: string, run: () => Promise<void> | void, timeout?: number, about?: ScenarioAbout) => void;
}
/** The sentences with no definition, or more than one, and the definitions no sentence uses. */
export declare function binding<W>(features: readonly GherkinFeature[], definitions: readonly StepDefinition<W>[]): {
    undefined: string[];
    ambiguous: string[];
    unused: string[];
};
/** What is wrong with the use cases the scenarios name, against the known ones and those said to be uncovered. */
export declare function useCaseProblems(features: readonly GherkinFeature[], known: readonly string[], uncovered: readonly string[]): string[];
/**
 * Every scenario of every feature, one test each, in a world of its own; and the two tests that hold the binding:
 * every sentence has exactly one definition, and every definition is used. With the options, the tests that hold
 * them (see the top of this file).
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
    /** The use cases there are (`UC-…` ids), and those with no scenario yet. */
    useCases?: {
        known: readonly string[];
        uncovered: readonly string[];
    };
    /** True on the main branch: a held scenario (`@skip`, `@wip`) fails the run. */
    main?: boolean;
    /** Other worlds, by the name a `@world:<name>` tag gives. */
    worlds?: Readonly<Record<string, (scenario: string) => Promise<W>>>;
}): void;
