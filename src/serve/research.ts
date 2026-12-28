export const RESEARCH_WORDS =
  /\b(research\w*|investigat\w*|find(?:ing)? out|look(?:ing)? into|compar\w*|audit\w*|survey\w*|explor\w*|analy[sz]\w*|stud(?:y|ies|ying)|review\w*|evaluat\w*|assess\w*|read(?:ing)? up)\b/i

/** What the session's agent said it finished, waiting for the turn or a subagent to end. */
export interface Told {
  /** What was declared (protocol 2.55.0, `TURN_KINDS`): `done`, `needs-decision` or `research-complete`. */
  event: string
  label: string
  /** A decision's choices; absent for none. */
  choices?: string[]
  at: number
}

/** A subagent's finished research, as an item of its own until the person opens the session. */
export interface Found {
  agent: string
  event: string
  label: string
  at: number
}

/** How many subagent items one session keeps at most; the oldest go first. */
export const FOUND_MOST = 8
