import { LIMITS, RESEARCH_COMPLETE_EVENT, oneLine } from 'kehikot-module-protocol';
const HERE = 'The person is notified and answers here, in this conversation. Make sure your reply asks it, ending with the question on its own line, then stop and wait.';
const OUTSIDE = 'This conversation runs outside Kehikot’s terminal: the person is notified and answers where it runs. Make sure your reply asks it, then stop and wait.';
const ANSWERS = {
    typed: HERE,
    copy: HERE,
    waits: HERE,
    elsewhere: OUTSIDE,
    'elsewhere-waits': OUTSIDE,
    unreachable: 'It belongs to no place in Kehikot, so the Inbox cannot take the person to it: ask the question in your reply, then stop and wait.',
};
/** A decision the person is notified of: `turn-end`, when this turn ends; otherwise as it stands already. */
export function decisionReply(question, told, way) {
    if (told === 'nowhere')
        return 'The question could not be put in the Inbox, so the person is not notified. Ask it here, in your reply, then stop and wait.';
    const asked = `“${oneLine(question, LIMITS.ACTIVITY_LABEL)}”`;
    const where = {
        'turn-end': `Noted. When this turn ends the person is notified that ${asked} needs their decision.`,
        now: `Noted. The person is notified now that ${asked} needs their decision.`,
        kept: `Noted. ${asked} is kept as a decision the person needs to make. No page of this project is open in Kehikot now, so they are notified once one is.`,
    }[told];
    return `${where} ${ANSWERS[way]}`;
}
/**
 * Done, or research, from a conversation whose turns' ends are not heard here. `state`: the Inbox shows
 * the conversation by what it is doing, and that line stands instead of the words said.
 */
export function endReply(kind, told) {
    if (told === 'nowhere')
        return 'This conversation has no line in the Inbox for this, so the person is not told.';
    if (told === 'state')
        return 'Noted. The Inbox shows this conversation by what it is doing, so the person sees there when it stops, and not these words.';
    const said = kind === RESEARCH_COMPLETE_EVENT ? 'The person is told “Research complete” in the Inbox' : 'The Inbox tells the person the work is finished';
    return told === 'now' ? `Noted. ${said} now.` : `Noted. ${said} once a page of this project is open in Kehikot; none is now.`;
}
