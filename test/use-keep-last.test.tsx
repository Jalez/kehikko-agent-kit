import { afterEach, beforeEach, describe, expect, test } from 'bun:test'
import { act, useRef } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { NOT_COVERED, keepInView, type Covered } from 'kehikot-module-protocol/client'
import { useKeepLast, type Screen } from 'kehikot-agent-kit/page/keep-last'

/*
 * The hook over the real React and the real protocol: what is moved is what the protocol's
 * `keepInView` says, and nothing is listened to while nothing is covered.
 */

class Emulator implements Screen {
  rows = 10
  listeners = new Set<() => void>()
  onRender(listener: () => void) {
    this.listeners.add(listener)
    return { dispose: () => void this.listeners.delete(listener) }
  }
}

function View({ term, covered }: { term: Emulator; covered: Covered }) {
  const holder = useRef<HTMLDivElement>(null)
  const held = useRef<Emulator | null>(term)
  useKeepLast(holder, held, covered)
  return <div><div ref={holder} id="holder" /></div>
}

let root: Root
let box: HTMLElement
let term: Emulator
const height = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'clientHeight')

beforeEach(() => {
  Object.defineProperty(HTMLElement.prototype, 'clientHeight', { configurable: true, get: () => window.innerHeight })
  box = document.body.appendChild(document.createElement('div'))
  root = createRoot(box)
  term = new Emulator()
})
afterEach(() => {
  act(() => root.unmount())
  box.remove()
  if (height) Object.defineProperty(HTMLElement.prototype, 'clientHeight', height)
})

const draw = (covered: Covered) => act(() => root.render(<View term={term} covered={covered} />))
const moved = () => (document.getElementById('holder') as HTMLElement).style.transform

describe('the emulator moved, never refitted', () => {
  test('nothing covered: not moved, and nothing listened to', () => {
    draw(NOT_COVERED)
    expect(moved()).toBe('')
    expect(term.listeners.size).toBe(0)
  })

  test('a footer over the last line: moved by what the protocol says, followed while it is there, and put back', () => {
    const covered: Covered = { ...NOT_COVERED, bottom: 32 }
    const shift = keepInView(covered, window.innerHeight, window.innerHeight)
    expect(shift).toBe(-32)
    draw(covered)
    expect(moved()).toBe(`translateY(${shift}px)`)
    expect(term.listeners.size).toBe(1)
    draw(NOT_COVERED)
    expect(moved()).toBe('')
    expect(term.listeners.size).toBe(0)
  })

  test('taken off the page, it listens to nothing', () => {
    draw({ ...NOT_COVERED, top: 28, bottom: 32 })
    expect(term.listeners.size).toBe(1)
    act(() => root.render(null))
    expect(term.listeners.size).toBe(0)
  })
})
