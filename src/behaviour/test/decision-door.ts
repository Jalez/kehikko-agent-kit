// Context-hook scenarios need an isolated loopback endpoint for each test.
type HookAnswer = (method: string, path: string, query: URLSearchParams, body: Record<string, unknown> | null, ticket: string | null) =>
  Promise<{ raw?: { bytes: unknown } | null; status: number } | null>

/** Record what the real context hook allowed to leave the shell, including empty requests. */
export function decisionDoor<Server>(
  answer: HookAnswer,
  serve: (options: { hostname: string; port: number; fetch(request: Request): Promise<Response> }) => Server,
) {
  const bodies: string[] = []
  const replies: string[] = []
  const server = serve({
    hostname: '127.0.0.1', port: 0,
    async fetch(request) {
      const url = new URL(request.url)
      const body = await request.text()
      bodies.push(body)
      const reply = await answer(request.method, url.pathname, url.searchParams, body ? JSON.parse(body) : null, request.headers.get('x-module-ticket'))
      const text = reply?.raw ? String(reply.raw.bytes) : null
      if (text) replies.push(text)
      return new Response(text, { status: reply?.status ?? 404 })
    },
  })
  return { server, bodies, replies }
}
