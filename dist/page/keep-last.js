import { useEffect, useRef } from 'react';
import { keepInView } from 'kehikot-module-protocol/client';
/**
 * The visible row, from 0, of the last line that must stay seen: the last row with text, or the
 * cursor's row, whichever is lower. The bottom row when the emulator says nothing.
 */
export function lastRow(screen) {
    const rows = Math.max(1, screen.rows);
    const active = screen.buffer?.active;
    if (!active)
        return rows - 1;
    let last = -1;
    for (let row = rows - 1; row >= 0; row -= 1) {
        if (active.getLine(active.viewportY + row)?.translateToString(true).trim()) {
            last = row;
            break;
        }
    }
    const cursor = active.baseY + active.cursorY - active.viewportY;
    if (cursor >= 0 && cursor < rows)
        last = Math.max(last, cursor);
    return last < 0 ? rows - 1 : last;
}
/**
 * Keep `holder`'s emulator's last line out from under what the host's rows cover. The holder is
 * moved with `transform` only; its parent must clip (`overflow: hidden`). Follows what the emulator
 * draws while anything is covered, so new output keeps its last line in view too.
 */
export function useKeepLast(holder, term, covered) {
    const now = useRef(covered);
    now.current = covered;
    const { top, bottom } = covered;
    useEffect(() => {
        const node = holder.current;
        if (!node)
            return;
        const place = () => {
            const terminal = term.current;
            const box = node.parentElement?.getBoundingClientRect();
            if (!terminal || !box)
                return;
            const screen = node.querySelector('.xterm-screen')?.getBoundingClientRect().height || node.clientHeight;
            const row = screen / Math.max(1, terminal.rows);
            const shift = keepInView(now.current, window.innerHeight, box.top + (lastRow(terminal) + 1) * row);
            node.style.transition = matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 'none' : 'transform 140ms ease';
            node.style.transform = shift ? `translateY(${shift}px)` : '';
        };
        place();
        if (top === 0 && bottom === 0)
            return;
        const drawn = term.current?.onRender(place);
        return () => drawn?.dispose();
    }, [holder, term, top, bottom]);
}
