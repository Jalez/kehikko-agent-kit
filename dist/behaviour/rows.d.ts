import type { Place } from '../page/place.js';
import type { CutKind, Places, Result } from '../record/model.js';
import type { sessionRecords } from '../record/sessions.js';
import type { FooterState, FooterItemInput } from '../page/footer.js';
import type { HeaderItemInput } from 'kehikot-module-protocol';
export declare const NOW: number;
/** Stable tokens let a scenario press the exact options declared in the rows file. */
export declare function conversationMenu(): {
    rows: {
        state?: "working" | undefined;
        id: string;
        label: string;
        lastActive: number;
        running: boolean;
    }[];
    actions: {
        option: (row: import("../page/conversations.js").ConversationRow) => import("../page/conversation-actions.js").RowControls;
        handles: (press: import("../page/conversation-actions.js").RowPress) => boolean;
        press(p: import("../page/conversation-actions.js").RowPress): Promise<true | string>;
    };
    changes: string[][];
};
export declare function conversationHeader(viewing: string | null): import("../page/conversations.js").HeaderItem[];
/** Exercise the real footer and menu at a fixed time, including provider controls. */
export declare function conversationRows<L>(footerItems: (state: Omit<FooterState, 'line'> & {
    line: L | null;
}) => FooterItemInput[], extra: HeaderItemInput[], live: L): {
    name: string;
    header: (import("../page/conversations.js").HeaderItem | {
        value: string;
        options: {
            id: string;
            label: string;
            remove?: {
                confirm: string;
            } | undefined;
            token?: string | undefined;
            detail?: string | undefined;
            group?: string | undefined;
            edit?: {
                text: string;
            } | undefined;
        }[];
        id: string;
        kind: "switch";
        label: string;
        group?: string | undefined;
        tool?: string | undefined;
        icon?: string | undefined;
        shortcut?: string | undefined;
        agents?: boolean | undefined;
    } | {
        id: string;
        kind: "toggle";
        label: string;
        checked: boolean;
        group?: string | undefined;
        tool?: string | undefined;
        icon?: string | undefined;
        shortcut?: string | undefined;
        agents?: boolean | undefined;
    } | {
        options: {
            id: string;
            label: string;
            remove?: {
                confirm: string;
            } | undefined;
            token?: string | undefined;
            detail?: string | undefined;
            group?: string | undefined;
            edit?: {
                text: string;
            } | undefined;
        }[];
        id: string;
        kind: "go";
        label: string;
        group?: string | undefined;
        tool?: string | undefined;
        icon?: string | undefined;
        shortcut?: string | undefined;
        agents?: boolean | undefined;
    } | {
        id: string;
        kind: "run";
        label: string;
        state?: "idle" | "busy" | "failed" | undefined;
        group?: string | undefined;
        tool?: string | undefined;
        icon?: string | undefined;
        open?: string | undefined;
        pinned?: boolean | undefined;
        result?: string | null | undefined;
        surface?: "fullscreen" | undefined;
        confirm?: boolean | undefined;
        copy?: {
            plain: string;
            html?: string | undefined;
        } | undefined;
        shortcut?: string | undefined;
        agents?: boolean | undefined;
        disabled?: string | null | undefined;
        signal?: {
            words: string;
            short: string;
        } | undefined;
    })[];
    footer: FooterItemInput[];
    state: boolean;
}[];
type RowCheck<K extends CutKind> = Pick<ReturnType<typeof sessionRecords<K>>, 'assign' | 'attach' | 'detach' | 'note' | 'rename'> & {
    project: string;
    target: string;
    active: string;
    placeKey(place: Place): string;
    readPlaces(project: string): Result<Places<K>>;
    change(project: string, edit: (places: Places<K>) => void, durable: boolean): Result<Places<K>>;
    expect(value: unknown): {
        toBe(expected: unknown): void;
        toEqual(expected: unknown): void;
    };
};
/** Exercise the consuming module's actual record policy and storage with its own session ids. */
export declare function checkConversationRows<K extends CutKind>({ project, target, active, placeKey, assign, attach, detach, note, readPlaces, rename, change, expect, }: RowCheck<K>): void;
export {};
