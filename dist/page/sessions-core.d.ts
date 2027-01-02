import type { OpenStep } from './open-step.js';
import { type MutableRefObject } from 'react';
import type { Answers, Holder, answerFor, stillAnswered } from './answers.js';
import type { Kehikko } from './place.js';
import type { Standing } from './terminal-view.js';
/**
 * The state of an agent module's Sessions page, and what keeps it: the place's list read (and read
 * again), the views the page keeps mounted and which one each place shows, what opens by itself when a
 * place is stood on, what each view's socket says, and the feed of every running session. The same in
 * every agent module; the page drawn from it is the module's. What differs is handed in: the module's
 * types (`SessionsTypes`), its rules for a place (`SessionsParts`) and its server (`SessionsApi`).
 */
/** Keep the ordinary blank terminal when empty, but never select another saved session after Delete. */
export declare function afterDetach(step: OpenStep, detached: boolean): OpenStep | null;
/** Whether two reads of a place's list say the same: then the one already held is kept, and nothing is drawn again. */
export declare function sameListing(a: unknown, b: unknown): boolean;
/** Whether the activity list said again is the one already held: then nothing is drawn again for it. */
export declare function sameItems(a: readonly unknown[], b: readonly unknown[]): boolean;
/** Whether the host's greeting says it takes `activity.set`, and so makes notices from it. */
export declare function holdsActivity(answers: readonly string[] | null | undefined): boolean;
/** A place as the page holds it: the project's folder with the key inside it (the module's `Standing`). */
export interface CorePlace {
    projectPath: string;
    projectId?: string;
    key: string;
    kehikko?: Kehikko | null;
    kehikkoName: string;
    kehikkoId: number | null;
    parts: readonly string[];
    partNames: Record<string, string>;
}
/** One row of a place's list, as far as the page lays what was said since over it. */
export interface CoreRow {
    task?: boolean;
    attention?: true;
    missing?: boolean;
    id: string;
    running?: boolean;
    label?: string;
}
/** A missing local transcript and competing attachments both need a person's choice. */
export declare function needsAttachmentChoice(listing: SessionsTypes['listing'] | null): boolean;
/** The module's own types, which the core carries through without reading further. */
export interface SessionsTypes {
    place: CorePlace;
    listing: {
        own?: string | null;
        attached?: readonly string[];
        sessions: readonly CoreRow[];
        others?: readonly CoreRow[];
    };
    state: unknown;
    context: unknown;
    elsewhere: Holder;
    said: CoreSaid;
    command: string;
}
/** What a view's socket said, as far as the core acts on it (the module's `Said`). */
export interface CoreSaid<T = unknown, C = unknown, E = Holder> {
    session?: string | null;
    label?: string;
    opened?: string;
    exists?: boolean;
    typed?: boolean;
    state?: T | null;
    since?: number;
    elsewhere?: E;
    background?: E;
    copyOf?: E;
    unchecked?: 'too-old' | 'failed';
    leftOut?: string[];
    moved?: string | null;
    folders?: 'changed' | 'same';
    meter?: {
        session: string;
        context: C | null;
        ready: string | null;
    };
    commanded?: {
        which: string;
        ok: boolean;
        why?: string;
    };
}
/** A view the page keeps mounted (the module's `View`). */
export interface CoreView<P extends CorePlace = CorePlace> {
    n: number;
    at: P;
    session: string | null;
    shownAt: number;
    kept: boolean;
    copy?: boolean;
    started?: true;
    chosen?: true;
    exact?: true;
}
/** What the core asks of the module's server. */
export interface SessionsApi<M extends SessionsTypes> {
    place(projectPath: string, key: string, projectId?: string | null): Promise<M['listing']>;
    rekey(projectPath: string, kehikko: {
        key: string;
        name: string;
        id?: number;
    }): Promise<void>;
    showing?(page: string, at: {
        projectPath: string;
        key: string;
        kehikkoName: string;
        partNames: string[];
        onScreen: boolean;
    } | null): Promise<void>;
    feed?(notices: boolean, heard: {
        state(stated: {
            session: string;
            state: M['state'] | null;
            since: number;
        }): void;
        notice(notice: never): void;
        activity?(items: never[]): void;
        sessions?(event?: {
            key?: string;
            session?: string;
        }): void;
        context?(said: {
            session: string;
            context: M['context'] | null;
        }): void;
        attached?(): void;
    }, project?: string | null, page?: string): () => void;
}
/** One thing another module asked to have shown here (`context.show`, the protocol's `SharedShow`). */
export interface Shown {
    subject: string;
    id: string;
    at?: string;
}
/** What opens for a place: the module's `decide`. */
export type { OpenStep } from './open-step.js';
/** The module's rules for a place and its words for a notice, as the core uses them. */
export interface SessionsParts<M extends SessionsTypes, N = never> {
    /** The module's id, as the host's containers name it. */
    id: string;
    /** The extension a notice is sent through. */
    notices: string;
    /** The server's reasons for closing a socket that the page acts on. */
    codes: {
        moved: number;
        rested: number;
        elsewhere: number;
        missing: number;
    };
    /** How many terminal views the page keeps mounted. */
    mostViews: number;
    placeId(at: Pick<CorePlace, 'projectPath' | 'projectId' | 'key'>): string;
    projectOf(at: Pick<CorePlace, 'projectPath' | 'projectId'>): string;
    relinked(views: readonly CoreView<M['place']>[], at: Pick<CorePlace, 'projectPath' | 'projectId'> | null): CoreView<M['place']>[] | null;
    surplus(views: readonly CoreView<M['place']>[], shown: number | null, most?: number): CoreView<M['place']>[];
    decide(listing: M['listing'], showing?: string | null): OpenStep;
    connected(listing: M['listing'] | null): readonly {
        id: string;
    }[];
    /** What to do about a `context.show`: the module's `showStep`, with the protocol's `showIsNews`. */
    showStep(show: Shown | null, actedOn: Shown | null, listing: M['listing'] | null): {
        do: 'none' | 'wait' | 'not-here';
    } | {
        do: 'switch';
        session: string;
    };
    noticeLine(notice: N, canvasEpic: string | null): Record<string, unknown> | null;
    /** What each place showed last, kept across reloads. */
    remembered: {
        at(project: string): {
            read(key: string): string | null;
            keep(key: string, session: string | null): void;
        };
    };
    /** What a person answered about a conversation another process has open. */
    answers: Answers;
    answerFor: typeof answerFor;
    stillAnswered: typeof stillAnswered;
    /** Anything more the module reads from what a view's socket said (its own meter's fields). */
    onSaid?(heard: M['said']): void;
}
/** The host, for what the core asks of it; null when nothing is framing the page. */
export interface CoreHosted {
    emit(extension: string, payload: Record<string, unknown>): Promise<unknown>;
    activity?: (items: never[]) => void;
    answers?: readonly string[] | null;
}
export interface SessionsInput<M extends SessionsTypes, I = unknown> {
    at: M['place'] | null;
    api: SessionsApi<M>;
    settleMs: number;
    hosted: CoreHosted | null;
    canvasEpic: string | null;
    containers: string;
    show: Shown | null;
    goTo?: {
        view: MutableRefObject<string | null>;
        doings: MutableRefObject<readonly I[]>;
    };
}
/** The state core of the Sessions page: everything the module's page draws, and what changes it. */
export declare function useSessionsCore<M extends SessionsTypes, I = unknown, N = never>(input: SessionsInput<M, I>, parts: SessionsParts<M, N>): {
    views: CoreView<M["place"]>[];
    setViews: import("react").Dispatch<import("react").SetStateAction<CoreView<M["place"]>[]>>;
    shownBy: Record<string, number>;
    standings: Record<number, Standing>;
    labels: Record<string, string>;
    states: Record<string, {
        state: M["state"] | null;
        since: number;
    }>;
    listing: {
        id: string;
        value: M["listing"];
    } | null;
    setListing: import("react").Dispatch<import("react").SetStateAction<{
        id: string;
        value: M["listing"];
    } | null>>;
    markDetached: () => void;
    awaitingChoice: boolean;
    recovery: {
        live: string | null;
        stale: {
            id: string;
            clear: () => void;
        } | null;
    };
    refusal: string | null;
    blocked: {
        place: string;
        session: string;
        there: M["elsewhere"] | null;
        left: boolean;
        copy?: true;
    } | null;
    setBlocked: import("react").Dispatch<import("react").SetStateAction<{
        place: string;
        session: string;
        there: M["elsewhere"] | null;
        left: boolean;
        copy?: true;
    } | null>>;
    hows: Record<number, {
        background?: M["elsewhere"];
        copyOf?: M["elsewhere"];
        unchecked?: "too-old" | "failed";
        leftOut?: string[];
    }>;
    moves: Record<number, string | null>;
    dismissed: Record<number, string>;
    setDismissed: import("react").Dispatch<import("react").SetStateAction<Record<number, string>>>;
    notMoved: string | null;
    setNotMoved: import("react").Dispatch<import("react").SetStateAction<string | null>>;
    log: boolean;
    setLog: import("react").Dispatch<import("react").SetStateAction<boolean>>;
    installing: {
        n: number;
        failed: string | null;
    } | null;
    setInstalling: import("react").Dispatch<import("react").SetStateAction<{
        n: number;
        failed: string | null;
    } | null>>;
    setAgain: import("react").Dispatch<import("react").SetStateAction<number>>;
    contexts: Record<string, M["context"] | null>;
    readies: Record<number, string | null>;
    commanded: Record<number, {
        which: M["command"];
        ok: boolean;
        why?: string;
        at: number;
    }>;
    commands: import("react").RefObject<((which: M["command"]) => boolean) | null>;
    typer: import("react").RefObject<((text: string, current?: () => boolean, finish?: (sent: boolean) => void) => boolean) | null>;
    doings: I[];
    refolded: Record<number, boolean>;
    setRefolded: import("react").Dispatch<import("react").SetStateAction<Record<number, boolean>>>;
    trying: boolean;
    count: import("react").RefObject<number>;
    id: string | null;
    read: M["listing"] | null;
    here: M["listing"] | null;
    view: CoreView<M["place"]> | null;
    drop: (n: number) => void;
    tryAgain: () => void;
    open: (session: string | null, copy?: boolean, chosen?: boolean, exact?: boolean) => void;
    copyHere: (stuck: {
        session: string;
        there: M["elsewhere"] | null;
    }) => void;
    stood: (one: CoreView<M["place"]>, next: Standing) => void;
    said: (one: CoreView<M["place"]>, heard: M["said"]) => void;
    framed: boolean;
};
