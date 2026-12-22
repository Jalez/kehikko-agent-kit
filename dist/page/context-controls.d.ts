export type Command = 'compact' | 'clear';
/** How long Clear stays armed for its second press. */
export declare const ARMED_MS = 6000;
type ContextLineProps = {
    ready: string | null;
    onCommand: (which: Command) => boolean;
    /** The server's answer to the last press, when it did not type it. */
    answer?: {
        which: Command;
        ok: boolean;
        why?: string;
        at: number;
    } | null;
    armedMs?: number;
};
/** Keep the panel, focus, two-press confirmation and feedback together. */
export declare function useContextControls({ ready, onCommand, answer, armedMs }: ContextLineProps, program: string, clearArmed: string): {
    open: boolean;
    setOpen: import("react").Dispatch<import("react").SetStateAction<boolean>>;
    armed: boolean;
    setArmed: import("react").Dispatch<import("react").SetStateAction<boolean>>;
    panel: string;
    trigger: import("react").RefObject<HTMLButtonElement | null>;
    box: import("react").RefObject<HTMLDivElement | null>;
    message: string | null;
    press: (which: Command) => void;
};
export {};
