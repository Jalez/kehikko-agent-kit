/** @jsxRuntime classic */
/** @jsx React.createElement */
import * as React from 'react';
import { type MutableRefObject, type ComponentType } from 'react';
import type { HostActions, HostStanding, HostEvents, HostStoreOptions, ServerStanding } from 'kehikot-module-protocol/client';
import { type PressAnswer } from 'kehikot-module-protocol/client';
import { showStep } from './conversations.js';
import type { Landed } from './land-on.js';
import { type Standing, type standing as readStanding } from './places.js';
import type { PageApi, PageTypes, PageToggle, SessionsPageParts, SessionsPageProps } from './sessions-page-parts.js';
export declare const TRYING = "Trying\u2026";
type ActivityItem = Parameters<HostActions['activity']>[0][number];
type HeaderItemInput = Parameters<HostActions['header']>[0][number];
type FooterItemInput = Parameters<HostActions['footer']>[0][number];
type Host = HostStanding & HostActions;
type UseHost = (id: string, events: HostEvents, options?: HostStoreOptions) => Host;
type Press = (press: {
    item: string;
    value?: string | boolean;
    place?: 'header' | 'footer';
    carried?: string;
}) => PressAnswer;
/**
 * What the page asks of a host beyond being told where it stands: carry a
 * notice, and draw this kehikko's conversations in the container's own menus.
 * Handed to `Sessions` whole, so that a test can stand one in and a page
 * nothing is framing has none.
 */
export interface Hosted {
    /** Send one extension payload through the host (`events.emit`). */
    emit(extension: string, payload: Record<string, unknown>): Promise<unknown>;
    /**
     * Say what the sessions are doing, whole (`activity.set`, protocol 1.5.0). The client sends it
     * to a host that answers the method, drops a list identical to the last, and sends nothing to
     * one that does not. Absent from a host stand-in that predates it.
     */
    activity?: (items: ActivityItem[]) => void;
    /**
     * The methods the host said it answers for this module (`hello.answers`), or null from a host
     * that did not say. A host that answers `activity.set` holds the activity list, and derives
     * the one-time notice from its transitions itself: this module then sends no `events.emit`.
     */
    answers?: readonly string[] | null;
    /** Declare the header items, whole. */
    header(items: HeaderItemInput[]): void;
    /**
     * Whether the host draws this module's declared footer (`hello.footer`, protocol 2.38.0): `true`,
     * or `false`/`null` from a host that does not (an older app, or before the greeting). Only when it
     * is `true` is the footer declared and the page's own bottom rows left undrawn.
     */
    drawsFooter?: boolean | null;
    /** The acts the host carries out inside the person's click (`hello.carries`, protocol 2.40.0): `copy` makes Copy a footer run. */
    carries?: readonly string[] | null;
    /** Declare the footer items, whole. */
    footer?: (items: FooterItemInput[]) => void;
    /** Where the page puts what takes a press. */
    presses: MutableRefObject<Press | null>;
    /**
     * Show this container large over the canvas (`view.expand`, protocol 2.58.0), on the person's press
     * on the tile. Absent from a host that does not say it answers it: the tile then shows the
     * conversation in place.
     */
    expand?: () => Promise<unknown>;
}
/** Go to it (protocol 2.120.0): what the page that hears an opened item reads of the view that lands. */
export interface GoTo {
    lander: MutableRefObject<((question: string | null, live: boolean) => Landed | null) | null>;
    view: MutableRefObject<string | null>;
    doings: MutableRefObject<readonly ActivityItem[]>;
}
/** Whether the host's greeting says it takes `activity.set`, and so makes notices from it: the agent kit's. */
type Parts<M extends PageTypes, N> = SessionsPageParts<M, ActivityItem, N>;
type AgentApi<M extends PageTypes> = PageApi<M> & {
    setResume?(project: string, value: boolean): Promise<{
        resumeCutOff: boolean;
    }>;
};
interface Module<M extends PageTypes, N> {
    id: string;
    notices: string;
    name: string;
    icon: string;
    api: AgentApi<M>;
    protocol: {
        useHost: UseHost;
        useFocus(host: Host): {
            parts: Parameters<typeof readStanding>[0]['parts'];
        };
        useServerStanding(): ServerStanding;
        coverFor(host: Pick<Host, 'where' | 'projectPath'> & {
            server: ServerStanding;
        }): SessionsPageProps<M>['cover'];
        showIsNews: Parameters<typeof showStep>[3];
        tileItemOf: Parts<M, N>['tileItem'];
    };
    places: Pick<Parts<M, N>, 'decide' | 'noticeLine' | 'placeId' | 'projectOf'> & {
        standing(host: Parameters<typeof readStanding>[0]): Standing | null;
        COPY: Parts<M, N>['words']['copy'];
        LEAVE: Parts<M, N>['words']['leave'];
        LEFT_OUT: string;
        standingWords: Parts<M, N>['words']['standing'];
        elsewhereSaid: Parts<M, N>['words']['elsewhere'];
    };
    footer: Parts<M, N>['words']['footer'];
    disconnectedLine: Parts<M, N>['words']['disconnected'];
    components: Parts<M, N>['components'];
    orphaned?: number;
    reviewOthers?: boolean;
    decisions?: boolean;
    toggles?: PageToggle[];
    useExtra?: Parts<M, N>['useExtra'];
    task?: {
        session(search: string): string | null;
        View: ComponentType<{
            session: string;
            theme: 'light' | 'dark';
            projectPath: string | null;
            onDrawn(): void;
            lander: GoTo['lander'];
        }>;
    };
}
/** Bind the host, page and optional capabilities once for an agent module. */
export declare function sessionApp<M extends PageTypes & {
    place: Standing;
}, N>(module: Module<M, N>): {
    App: () => React.JSX.Element;
    Sessions: ({ api, settleMs, ...props }: Omit<SessionsPageProps<M, {
        id: string;
        state: "done" | "working" | "attention";
        label: string;
        projectId?: string | undefined;
        refs?: string[] | undefined;
        session?: string | undefined;
        question?: {
            text: string;
            to: {
                module: string;
                session: string;
            };
            choices?: string[] | undefined;
            replyTo?: number | undefined;
        } | undefined;
        project?: string | undefined;
        place?: {
            space?: string[] | undefined;
            epic?: string | undefined;
            parts?: string[] | undefined;
            kehikko?: string | undefined;
        } | undefined;
        since?: number | undefined;
        detail?: string | undefined;
        priority?: "urgent" | "normal" | "low" | undefined;
        group?: string | undefined;
        event?: string | undefined;
    }>, "parts" | "hosted" | "api" | "settleMs"> & {
        api?: AgentApi<M>;
        settleMs?: number;
        hosted?: Hosted | null;
    }) => React.JSX.Element;
};
export type AgentTypes<Listing, State, Context, Elsewhere, Said, Command> = {
    place: Standing;
    listing: Listing;
    state: State;
    context: Context;
    elsewhere: Elsewhere;
    said: Said;
    command: Command;
};
/** A single task has no session switcher. Land only after its terminal mounts. */
export declare function useTaskHost(useHost: UseHost, id: string, session: string): {
    host: Host;
    lander: React.RefObject<((question: string | null, live: boolean) => Landed | null) | null>;
};
export {};
