import { type ConversationRow } from './conversations.js';
export interface RowProof {
    pass: string;
    token: string;
}
export interface RowPress {
    pass?: string;
    item: string;
    value?: string | boolean;
    place?: 'header' | 'footer';
    optionAction?: 'edit' | 'delete';
    token?: string;
    text?: string;
}
export interface RowControls {
    token?: string;
    edit?: {
        text: string;
    };
    remove?: {
        confirm: string;
    };
}
interface Inputs {
    at: {
        projectPath: string;
        key: string;
    } | null;
    rows: readonly ConversationRow[];
    api: {
        rename?(projectPath: string, key: string, session: string, label: string, proof: RowProof): Promise<unknown>;
    };
    detach(session: string, proof: RowProof): Promise<void>;
    refresh(): void;
}
/** One snapshot for both the declared controls and the presses we will accept. */
export declare function conversationActions({ at, rows, api, detach, refresh }: Inputs, lock: {
    current: boolean;
}, nonce: string): {
    option: (row: ConversationRow) => RowControls;
    handles: (press: RowPress) => boolean;
    press(p: RowPress): Promise<true | string>;
};
export declare function useConversationActions(inputs: Inputs): {
    nonce: string;
    option: (row: ConversationRow) => RowControls;
    handles: (press: RowPress) => boolean;
    press(p: RowPress): Promise<true | string>;
};
export {};
