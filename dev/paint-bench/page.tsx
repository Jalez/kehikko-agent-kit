import { createElement as h, useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'

/* Swapped for the view of the ref being measured, when the bench is given one (`bench.ts`). */
import { TerminalView } from '../../src/page/terminal-view.ts'

/**
 * One module page of the bench: one session's terminal, as an agent module's page mounts it, watching the
 * stream the bench's server plays. `visible=0` is a page the host keeps hidden (`kehikot.visible` false),
 * which the module hands on as `watched` (every agent module's `Sessions`). The host page can change it
 * with a `bench.visible` message, as the host does.
 */
const asked = new URLSearchParams(location.search)
const session = asked.get('n') ?? '0'

function Page() {
  const [visible, setVisible] = useState(asked.get('visible') !== '0')
  useEffect(() => {
    const heard = (event: MessageEvent) => {
      const data = event.data as { type?: string; visible?: boolean } | null
      if (data?.type === 'bench.visible') setVisible(Boolean(data.visible))
    }
    window.addEventListener('message', heard)
    return () => window.removeEventListener('message', heard)
  }, [])
  return h(TerminalView, { theme: 'dark', target: { what: 'watch', session, handle: session, settled: session }, shown: true, watched: visible })
}

createRoot(document.getElementById('root')!).render(h(Page))
