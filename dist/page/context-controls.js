import { useEffect, useId, useRef, useState } from 'react';
/** How long Clear stays armed for its second press. */
export const ARMED_MS = 6_000;
/** How long a sentence the line said in place of the figure stays. */
const SAID_MS = 6_000;
/** Keep the panel, focus, two-press confirmation and feedback together. */
export function useContextControls({ ready, onCommand, answer = null, armedMs = ARMED_MS }, program, clearArmed) {
    const [open, setOpen] = useState(false);
    const [armed, setArmed] = useState(false);
    const [said, setSaid] = useState(null);
    const panel = useId();
    const trigger = useRef(null);
    const box = useRef(null);
    /* Armed for a while, and no longer: a second press long after the first is not an answer to it. */
    useEffect(() => {
        if (!armed)
            return;
        const off = setTimeout(() => setArmed(false), armedMs);
        return () => clearTimeout(off);
    }, [armed, armedMs]);
    /* Not ready any more: nothing stays armed. */
    useEffect(() => {
        if (ready)
            setArmed(false);
    }, [ready]);
    useEffect(() => {
        if (!said)
            return;
        const off = setTimeout(() => setSaid(null), SAID_MS);
        return () => clearTimeout(off);
    }, [said]);
    useEffect(() => {
        if (answer && !answer.ok && answer.why)
            setSaid({ text: answer.why, at: answer.at });
    }, [answer?.at]);
    /* The breakdown closes on Escape and on a press outside it; focus goes back to what opened it. */
    useEffect(() => {
        if (!open && !armed)
            return;
        const key = (event) => {
            if (event.key !== 'Escape')
                return;
            if (open) {
                setOpen(false);
                trigger.current?.focus();
            }
            setArmed(false);
        };
        const press = (event) => {
            if (box.current && !box.current.contains(event.target))
                setOpen(false);
        };
        window.addEventListener('keydown', key);
        window.addEventListener('pointerdown', press);
        return () => {
            window.removeEventListener('keydown', key);
            window.removeEventListener('pointerdown', press);
        };
    }, [open, armed]);
    const press = (which) => {
        if (ready) {
            setArmed(false);
            setSaid({ text: `${which === 'compact' ? 'Compact' : 'Clear'} waits: ${ready}`, at: Date.now() });
            return;
        }
        if (which === 'clear' && !armed) {
            setArmed(true);
            return;
        }
        setArmed(false);
        const went = onCommand(which);
        setSaid({ text: went ? (which === 'compact' ? `Compact sent: ${program} is compacting the conversation.` : 'Clear sent: a new conversation starts here.') : 'The session’s connection is not open; nothing was sent.', at: Date.now() });
    };
    const message = armed ? clearArmed : said?.text ?? null;
    return { open, setOpen, armed, setArmed, panel, trigger, box, message, press };
}
