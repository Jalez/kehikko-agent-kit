import { createElement as h, useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'

import { TerminalView } from '../../src/page/terminal-view.ts'

/**
 * One module page for the input drive: one session's terminal, as an agent module's page mounts it. The drive
 * switches it away and back as a space switch does (`drive.shown`, posted to the window): the view stays mounted,
 * hidden, as every agent module's `Sessions` keeps a view it left.
 */
function Page() {
  const [shown, setShown] = useState(true)
  useEffect(() => {
    const heard = (event: MessageEvent) => {
      const data = event.data as { type?: string; shown?: boolean } | null
      if (data?.type === 'drive.shown') setShown(Boolean(data.shown))
    }
    window.addEventListener('message', heard)
    return () => window.removeEventListener('message', heard)
  }, [])
  return h(
    'div',
    { style: { height: '100%' }, hidden: !shown },
    h(TerminalView, { theme: 'dark', target: { what: 'watch', session: 'drive', handle: 'drive', settled: 'drive' }, shown, watched: shown }),
  )
}

createRoot(document.getElementById('root')!).render(h(Page))
