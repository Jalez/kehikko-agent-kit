/* A standalone module. Tests copy its compiled file beside the pretend executable, outside the checkout. */
export async function callTool(said: string, doors: ReadonlyMap<string, string>, client: string,
  out: (text: string) => void, metadata?: Record<string, unknown>) {
  const [, server, tool, ...args] = said.split(' ')
  const url = doors.get(server ?? '')
  if (!url) out(`no MCP server ${server}\n`)
  else {
    try {
      const call = (body: unknown, id?: string) => fetch(url, { method: 'POST', headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream', ...(id ? { 'mcp-session-id': id } : {}) }, body: JSON.stringify(body) })
      const init = await call({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: client, version: '0' } } })
      const sid = init.headers.get('mcp-session-id') ?? undefined
      const answer = await call({ jsonrpc: '2.0', id: 2, method: 'tools/call', params: { name: tool, arguments: args.length ? JSON.parse(args.join(' ')) : {}, ...(metadata ? { _meta: metadata } : {}) } }, sid)
      out(`mcp ${server} ${tool}: ${(await answer.text()).slice(0, 2000)}\n`)
    } catch (error) {
      out(`mcp ${server} ${tool} failed: ${error instanceof Error ? error.message : String(error)}\n`)
    }
  }
}

export function terminalReports(app: string, enabled: boolean, write: (text: string) => void) {
  let reported = ''
  return {
    last: () => reported,
    report(state: string) {
      const said = `\u001b]7501;state=${state}:app=${app}\u001b\\`
      if (!enabled || said === reported) return
      reported = said
      write(said)
    },
  }
}

export function progressDots(out: (text: string) => void) {
  let dots: ReturnType<typeof setInterval> | null = null
  return {
    start() { dots = setInterval(() => out('.'), 1000) },
    quiet() {
      if (dots) clearInterval(dots)
      dots = null
    },
  }
}

export async function trustLine(buffer: string, typed: AsyncIterator<unknown>, eof: () => never) {
  let at: number
  while ((at = buffer.search(/[\r\n]/)) < 0) {
    const next = await typed.next()
    if (next.done) eof()
    buffer += String(next.value)
  }
  return { answer: buffer.slice(0, at), rest: buffer.slice(at + 1) }
}

/** Help and tool calls stay on the terminal. Only ordinary input starts a turn. */
export async function terminalInput(said: string, doors: ReadonlyMap<string, string>, client: string,
  out: (text: string) => void, turn: (said: string) => Promise<void>) {
  if (said === '/help') out('help: the stand-in has no help\n')
  else if (said.startsWith('/mcp ')) await callTool(said, doors, client, out)
  else {
    await turn(said)
    out(`you said: ${said}\n`)
  }
}
