import type { RowControls } from '../page/conversation-actions.js';
interface Assertions {
    (value: unknown): {
        toEqual(expected: unknown): void;
        toContainEqual(expected: unknown): void;
        toMatchObject(expected: object): void;
        toContain(value: string): void;
        toBeNull(): void;
        toHaveLength(length: number): void;
        toBe(expected: boolean): void;
    };
    objectContaining(value: object): unknown;
    arrayContaining(value: string[]): unknown;
}
interface Controls {
    name: string;
    header: readonly {
        id: string;
        kind: string;
        options?: readonly (RowControls & {
            id: string;
            label: string;
        })[];
    }[];
    footer: readonly {
        id: string;
    }[];
}
export declare function menuStepsFor<Row extends Controls>(rows: readonly Row[], command: string, expect: Assertions): import("./gherkin.js").StepDefinition<{
    controls: Row;
    args: string[];
}>[];
declare const auth: {
    epic: string;
    parts: never[];
    kehikko: {
        key: string;
    };
    kehikkoName: string;
};
type Result<T> = {
    ok: true;
    value: T;
} | {
    ok: false;
    error: string;
};
export declare function connectionStepsFor<RecordData extends {
    sessions: object;
}>(expect: Assertions, { readPlaces, ownOf, placeKey, disconnect, isDetached, assign }: {
    readPlaces(project: string): Result<RecordData>;
    ownOf(record: RecordData, key: string): string | null;
    placeKey(place: typeof auth): string;
    disconnect(project: string, id: string): {
        ok: true;
    } | {
        ok: false;
        error: string;
    };
    isDetached(record: RecordData, id: string): boolean;
    assign(project: string, place: typeof auth, id: string, options: {
        own: true;
    }): Result<RecordData>;
}): import("./gherkin.js").StepDefinition<{
    project: string;
}>[];
export declare class ProgramScenario<Row> {
    controls: Row;
    id: string;
    args: string[];
    events: string[];
    constructor(controls: Row);
    text: string;
    end(): Promise<void>;
}
export declare function sessionStepsFor(expect: Assertions, name: string, program: {
    newId(): string;
    isId(id: string): boolean;
    resume(id: string, title: string): string[];
}, launch: (id: string) => string[], initial: (id: string) => string[], resumed: (id: string) => string[]): import("./gherkin.js").StepDefinition<{
    id: string;
    args: string[];
}>[];
export declare function manualSkillSteps(expect: Assertions, command: string, notes: (skills: {
    name: string;
    description: string;
    implicit: false;
    state: 'callable';
    by: string;
    module: string;
}[]) => string | null | undefined): import("./gherkin.js").StepDefinition<{
    text: string;
}>[];
export {};
