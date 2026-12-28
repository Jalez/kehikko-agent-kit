import type { AgentMessage, TurnEnd } from 'kehikot-module-protocol'
import { chatDecision, inboxDecisions } from './decision-commands.js'
import type { DecisionRecord } from './decisions.js'

type Question = TurnEnd & { at: number; id: string }
export interface DecisionRun {
  projectPath: string
  settled: string | null
  decision: Question | null
  unfiled?: Question[]
}

export interface DecisionPort {
  module: string
  now(): number
  changed(): void
  /** Only a verified owner. Return nothing for a switched terminal. */
  owner(token: string): { project: string; session: string } | undefined
  resolve(project: string, session: string, edit: (entry: DecisionRecord) => boolean): void
  keepDecision(project: string, session: string, question: Question): void
}

export class RunDecisions {
  constructor(private readonly port: DecisionPort) {}

  received(token: string, messages: readonly AgentMessage[]): void {
    if (!messages.some(one => one.from.person && one.answerItem)) return
    const owner = this.port.owner(token)
    if (!owner) return
    this.port.resolve(owner.project, owner.session, entry =>
      inboxDecisions(this.port.module, entry, owner.session, messages, this.port.now()))
  }

  command(project: string, session: string, command: string): void {
    this.port.resolve(project, session, entry => !!chatDecision(entry, command, this.port.now()))
  }

  askDecision(run: DecisionRun, end: TurnEnd): string {
    const question = { ...end, at: this.port.now(), id: crypto.randomUUID() }
    run.decision = question
    if (run.settled) this.port.keepDecision(run.projectPath, run.settled, question)
    else {
      run.unfiled ??= []
      run.unfiled.push(question)
      this.port.changed()
    }
    return question.id
  }

  fileQuestions(run: DecisionRun): void {
    if (!run.settled || !run.unfiled) return
    for (const question of run.unfiled) this.port.keepDecision(run.projectPath, run.settled, question)
    delete run.unfiled
  }
}
