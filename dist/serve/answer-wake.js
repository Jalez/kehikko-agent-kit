import { isModuleMessage, isPersonMessage } from 'kehikot-module-protocol';
/**
 * Where a conversation no run holds stands for a message (protocol `DeliveryState`): working is `busy`; waiting for
 * the person is `asks`, unless it waits at its prompt on a question it asked in its reply that it was not woken for
 * yet (`decision`, the open question's `at`; `woken`, the `at` it was last woken for); anything else `asleep`.
 */
export function asleepState(job, decision, woken) {
    if (job?.state === 'working')
        return 'busy';
    if (job?.state !== 'needs-you')
        return 'asleep';
    return decision !== null && job.status === 'idle' && woken !== decision ? 'asleep' : 'asks';
}
/**
 * Whether a message waiting for a conversation listed only for its question (`answersOnly`: asleep longer than a day,
 * kept for its question alone) may wake it: one to it alone, from the person — or from another conversation, a placed
 * one or one outside Kehikot, while it was not woken for this question yet (`once`). Never a module's notice.
 */
export function answersQuestion(message, once) {
    if (!message.to.session)
        return false;
    return isPersonMessage(message) || (once && !isModuleMessage(message));
}
/**
 * The one wake per question, in memory, by the conversation's key (its session id). The module's delivery listing
 * calls `relist` when it starts and `state` for each asleep conversation it lists; its `resumeFor` calls `woke` once it
 * has opened one for a message; its `deliveryOf` asks `mayWakeFor` before `answersQuestion`.
 */
export class QuestionWakes {
    /** The asleep conversations last listed that keep a question open, by key: their token and the question's `at`. */
    open = new Map();
    /** The question's `at` each conversation was last woken for by a message, by key. */
    woken = new Map();
    /** A new delivery listing: what was listed before is not asleep any more until it is listed again. */
    relist() {
        this.open.clear();
    }
    /** List an asleep conversation, with the `at` of the question it keeps open (null for none): its delivery state. */
    state(key, token, decision, job) {
        if (decision !== null)
            this.open.set(key, { token, decision });
        else
            this.open.delete(key);
        return asleepState(job, decision, this.woken.get(key));
    }
    /** It was opened for a message: woken for the question it keeps open, and not again for the same one. */
    woke(key) {
        const open = this.open.get(key);
        if (open)
            this.woken.set(key, open.decision);
    }
    /** Whether another conversation's message may still wake the asleep conversation behind `token`: it keeps a question open, and was not woken for it yet. */
    mayWakeFor(token) {
        for (const [key, open] of this.open)
            if (open.token === token)
                return this.woken.get(key) !== open.decision;
        return false;
    }
}
