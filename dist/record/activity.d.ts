/** Inbox activity from sessions and their records. Placement and presentation come from the provider. */
import { type DoorPlace, type TurnEnd, type TurnKind } from 'kehikot-module-protocol';
import { type DecisionRecord } from '../run/decisions.js';
import { type ActivityRow, needsYou } from '../run/rows.js';
import type { State, Unviewed, WatchSession, CutOff } from '../run/watch.js';
import { type saidName } from '../serve/names.js';
import { activityPlace, type Waiting } from '../serve/needs-you.js';
import { type AnswerWay } from '../serve/told.js';
type Place = NonNullable<ActivityRow['place']>;
type Question = TurnEnd & {
    id: string;
    at: number;
};
type Background = Unviewed & {
    started?: number | null;
};
type Live = Parameters<typeof needsYou>[0] & {
    joined: unknown;
    turnEnd: TurnEnd | null;
    what: string;
    ended: boolean;
    id: string;
    projectPath: string;
    state: State | null;
    stateSince: number;
    label: string;
    startedAt: number;
    at: Parameters<typeof activityPlace>[0];
    switchedTo?: string;
    waiting?: Waiting | null;
    unfiled?: Question[];
    found: {
        agent: string;
        label: string;
        at: number;
        event: string;
    }[];
};
type Entry = {
    epic: string | null;
    parts: string[];
    kehikko: {
        key?: string;
    } | null;
    sessions: string[];
    own?: string;
};
type Records<C extends CutOff> = {
    places: Record<string, Entry>;
    sessions: Record<string, Omit<WatchSession, 'cutOff'> & DecisionRecord & {
        cutOff?: {
            open: C[];
        };
        added: string;
        lastActive: string | null;
        title?: string;
        task?: unknown;
        kept?: unknown;
    }>;
};
interface Provider<R extends Live, P extends Records<C>, C extends CutOff> {
    module: string;
    PLACE_TOKEN: RegExp;
    placedKeys: ReadonlyMap<string, string>;
    readPlaces(project: string): {
        ok: true;
        value: P;
    } | {
        ok: false;
    };
    byToken(places: P, token: string): {
        id: string;
        home: string | null;
    } | null;
    homeOf(places: P, id: string): string | null;
    tokenFor(project: string, id: string, fresh: () => string): string | null;
    sameProject(run: R, project: string): boolean;
    endOf(run: R): TurnEnd;
    saidName(one: Parameters<typeof saidName>[0]): string;
    placeEntryFor(places: P, id: string): P['places'][string] | null;
    placeAt(places: P, key: string): Parameters<typeof activityPlace>[0];
    placeSpace(entry: Entry): string;
    decisionRows(entry: DecisionRecord, project: string, id: string, place: Place | undefined, now: number): ActivityRow[];
    decisionPriority(row: ActivityRow): number;
    cutOffWords(open: C[]): {
        said: string;
        detail: string;
    };
    livePlace?(run: R): Place | null;
    backgroundPlace?(one: Background): Place | null;
    unavailable?(places: P, id: string): boolean;
    started?(run: R): number;
    appendRefusal?(rows: ActivityRow[], run: R, place: Place, to: {
        module: string;
        session: string;
    }): void;
    cutOffState?: 'done' | 'attention';
    requireOwner?: boolean;
    useTitleWords?: boolean;
    liveStateOnly?: boolean;
    useRecordedTitle?: boolean;
}
interface Reports {
    toldAdopted: Map<string, ActivityRow>;
    now(): number;
    keepDecision(project: string, id: string, asked: Question): void;
    answerWay(token: string, project: string, id: string): AnswerWay;
    changed(): void;
    projects: ReadonlySet<string>;
    know(project: string): void;
    switchedToken?(token: string): boolean;
    activity(project: string): ActivityRow[];
    shownIn(project: string): boolean;
    ownTitles?: ReadonlyMap<string, string>;
    branches?: ReadonlyMap<string, string>;
}
export declare function rowPlace(entry: Entry | null): Place | undefined;
export declare function sessionActivity<R extends Live, P extends Records<C>, C extends CutOff>(provider: Provider<R, P, C>): {
    activityRows: (runs: Iterable<R>, project?: string | null, unviewed?: Iterable<Background>, more?: Iterable<ActivityRow>, titles?: ReadonlyMap<string, string>, branches?: ReadonlyMap<string, string>, asking?: ReadonlyMap<string, Waiting>) => ActivityRow[];
    currentActivity: (outlived: (row: ActivityRow) => boolean, runs: Iterable<R>, project?: string | null | undefined, unviewed?: Iterable<Background> | undefined, more?: Iterable<ActivityRow> | undefined, titles?: ReadonlyMap<string, string> | undefined, branches?: ReadonlyMap<string, string> | undefined, asking?: ReadonlyMap<string, Waiting> | undefined) => ActivityRow[];
    recordRows: (places: P, projectPath: string, now: number, titles?: ReadonlyMap<string, string>, branches?: ReadonlyMap<string, string>, active?: (id: string) => State | null, gone?: ReadonlySet<string>) => ActivityRow[];
    tellAdopted: (reports: Reports, token: string, kind: string, label: string, choices?: string[]) => string | null;
    tellVouched: (reports: Reports, token: string, kind: string, label: string, place: Pick<DoorPlace, "project" | "conversation" | "address">, choices?: string[]) => string | null;
    tellUnheard: (reports: Reports, askDecision: (run: R, end: TurnEnd) => string, run: R, token: string, kind: TurnKind, words: string, choices?: string[]) => string;
};
export {};
