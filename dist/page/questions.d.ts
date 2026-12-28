/** @jsxRuntime classic */
/** @jsx React.createElement */
import * as React from 'react';
type Item = Parameters<import('kehikot-module-protocol/client').HostActions['activity']>[0][number];
type Send = (text: string, current: () => boolean, finished: (sent: boolean) => void) => boolean;
export declare function Questions({ items, session, opened, ready, send }: {
    items: readonly Item[];
    ready: boolean;
    session: string;
    opened?: string | null;
    send?: Send;
}): React.JSX.Element | null;
export {};
