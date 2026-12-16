/**
 * What an agent at work prints, played the same way every run: a spinner line rewritten in place, an answer
 * streamed a few words at a time, and the prompt box under it redrawn — the shape of a Claude Code turn (Ink
 * redraws its frame with cursor moves and line clears, in colour). About 11 KB a second per session.
 */
const WORDS = 'the page renders only terminals on screen and a hidden session buffers its output until it is shown again with nothing lost'.split(' ')
const SPIN = ['·', '✢', '✳', '✶', '✻', '✽']
const ESC = '\x1b'

export interface Player {
  /** The screen as a view attaching is sent it. */
  screen(): string
  /** What is printed at tick `n` (every `TICK_MS`). */
  tick(n: number): string
}

export const TICK_MS = 40

export function player(seed: number): Player {
  let word = seed * 7
  const next = () => WORDS[word++ % WORDS.length]!
  const box = (n: number) =>
    `${ESC}[2K${ESC}[38;5;245m╭${'─'.repeat(70)}╮${ESC}[0m\r\n${ESC}[2K${ESC}[38;5;245m│${ESC}[0m > ${' '.repeat(66)}${ESC}[38;5;245m│${ESC}[0m\r\n` +
    `${ESC}[2K${ESC}[38;5;245m╰${'─'.repeat(70)}╯${ESC}[0m\r\n${ESC}[2K  ${ESC}[2m⏵⏵ auto mode · ${n} tokens${ESC}[0m`
  /* Under the answer, five lines: the spinner, the prompt box (three) and the status line; the cursor ends on the last. */
  const frame = (n: number) =>
    `${ESC}[2K${ESC}[38;5;174m${SPIN[n % SPIN.length]} Working… (${Math.floor((n * TICK_MS) / 1000)}s · ↓ ${n * 3} tokens · esc to interrupt)${ESC}[0m\r\n` + box(n * 3)
  return {
    screen: () => `${ESC}[2J${ESC}[H${ESC}[1mSession ${seed}${ESC}[0m\r\n\r\n${frame(0)}`,
    tick(n) {
      /* Back up to the spinner line (Ink redraws its frame in place). */
      let out = `${ESC}[4A\r`
      /* Every third tick, a line of the answer goes in above the frame, in colour, and the frame moves down a line. */
      if (n % 3 === 0) {
        const words = Array.from({ length: 9 }, (_, i) => (i % 4 === 1 ? `${ESC}[36m${next()}${ESC}[0m` : next())).join(' ')
        out += `${ESC}[2K● ${words}\r\n`
      }
      return out + frame(n)
    },
  }
}
