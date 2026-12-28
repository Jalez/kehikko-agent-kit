import { chatDecision, inboxDecisions } from './decision-commands.js';
export class RunDecisions {
    port;
    constructor(port) {
        this.port = port;
    }
    received(token, messages) {
        if (!messages.some(one => one.from.person && one.answerItem))
            return;
        const owner = this.port.owner(token);
        if (!owner)
            return;
        this.port.resolve(owner.project, owner.session, entry => inboxDecisions(this.port.module, entry, owner.session, messages, this.port.now()));
    }
    command(project, session, command) {
        this.port.resolve(project, session, entry => !!chatDecision(entry, command, this.port.now()));
    }
    askDecision(run, end) {
        const question = { ...end, at: this.port.now(), id: crypto.randomUUID() };
        run.decision = question;
        if (run.settled)
            this.port.keepDecision(run.projectPath, run.settled, question);
        else {
            run.unfiled ??= [];
            run.unfiled.push(question);
            this.port.changed();
        }
        return question.id;
    }
    fileQuestions(run) {
        if (!run.settled || !run.unfiled)
            return;
        for (const question of run.unfiled)
            this.port.keepDecision(run.projectPath, run.settled, question);
        delete run.unfiled;
    }
}
