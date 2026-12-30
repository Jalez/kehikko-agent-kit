export declare function recoveryScope(place: unknown, listing?: {
    attached?: readonly string[];
    own?: string | null;
    sessions: readonly {
        id: string;
        missing?: boolean;
        task?: boolean;
    }[];
} | null): string;
type Action = 'Keep' | 'Detach';
/** A change of place or membership discards consent, even if the old list later returns. */
export declare function useRecovery(scope: string, attached: readonly string[], apply: (action: Action, id: string) => unknown): {
    ask: (action: Action, id: string) => void;
    prompt: null;
} | {
    ask: (action: Action, id: string) => void;
    prompt: import("react").DetailedReactHTMLElement<{
        role: "group";
        'aria-label': string;
        className: string;
        onKeyDown: (event: React.KeyboardEvent) => void;
    }, HTMLElement>;
};
export {};
