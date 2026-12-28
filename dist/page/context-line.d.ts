/** @jsxRuntime classic */
/** @jsx React.createElement */
import * as React from 'react';
import type { ComponentType, ComponentProps, ReactNode } from 'react';
import { type Command } from './context-controls.js';
import type { FooterContext, FooterWords } from './footer.js';
/** One accessible meter and command pair. Each program explains its own accounting. */
export declare function contextLine<C extends FooterContext>({ Button, program, empty, describe, tick, percentOf, contextWords, tokensSaid, costSaid, CLEAR_ARMED, NO_SPLIT, COMPACT_MEANS, CLEAR_MEANS, }: Pick<FooterWords<C>, 'program' | 'contextWords' | 'tokensSaid' | 'costSaid'> & {
    Button: ComponentType<ComponentProps<'button'> & {
        size: 'sm';
        variant: 'outline' | 'destructive';
    }>;
    empty: string;
    describe(context: C): [string, string][];
    tick?(context: C): number;
    percentOf(tokens: number, window: number): number;
    CLEAR_ARMED: string;
    NO_SPLIT: string;
    COMPACT_MEANS: string;
    CLEAR_MEANS: string;
}): (props: {
    children?: ReactNode;
    context: C | null;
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
}) => React.JSX.Element;
/** Token counts reported for the most recent request or answer. */
export declare function requestRows(context: {
    model?: {
        name: string;
        id: string;
    } | null;
    split?: {
        input: number;
        cacheRead: number;
        cacheWrite: number;
        output: number;
    } | null;
    afterCompact?: boolean;
}, label: string, after: string): [string, string][];
export declare function inUse(context: FooterContext, percent: string, empty: string): string;
export declare function compactionRow(compacted: {
    times: number;
    last: {
        trigger: string;
        at: number | null;
        before: number | null;
        after: number | null;
    };
} | null | undefined, tokensSaid: (tokens: number) => string, empty: string): [string, string];
