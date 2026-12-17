/**
 * When each session last called a tool, for the host (protocol 2.192.0, `sessions.tools`): how it tells a quiet turn from a
 * stalled one. Said from the hooks the module already has; none is added for it, and how often it is sent is the protocol's
 * (`toolReporter`). Only guarded tools are heard before they run, so `post` does not say that nothing runs.
 *
 * No call ids: a call that was refused or failed may never be said to be over, and an id kept for it would leave the
 * session in that call. The latest word counts.
 */
export class ToolCalls {
    reporter;
    /** Sessions whose last word is that a call is about to run. */
    open = new Set();
    /** `reporter` is null with no host to tell. */
    constructor(reporter) {
        this.reporter = reporter;
    }
    note(token, phase) {
        if (phase === 'pre')
            this.open.add(token);
        else
            this.open.delete(token);
        this.reporter?.note(token, phase);
    }
    /** The turn is over, and with it a call nobody said the end of. With none open nothing is said: the last call stands. */
    turnOver(token) {
        if (this.open.has(token))
            this.note(token, 'post');
    }
    stop() {
        this.open.clear();
        this.reporter?.stop();
    }
}
