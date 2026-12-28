import type { FooterState, FooterItemInput } from '../page/footer.js';
import type { HeaderItemInput } from 'kehikot-module-protocol';
export declare const NOW: number;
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
            detail?: string | undefined;
            group?: string | undefined;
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
            detail?: string | undefined;
            group?: string | undefined;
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
        copy?: {
            plain: string;
            html?: string | undefined;
        } | undefined;
        shortcut?: string | undefined;
        agents?: boolean | undefined;
        disabled?: string | null | undefined;
        confirm?: boolean | undefined;
        signal?: {
            words: string;
            short: string;
        } | undefined;
    })[];
    footer: FooterItemInput[];
    state: boolean;
}[];
