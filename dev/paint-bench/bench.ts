/**
 * The bench for what a page with many live agent terminals costs the machine: the same script before and
 * after a change to the view, so the two numbers can be compared.
 *
 *   bun dev/paint-bench/bench.ts                      # the view in this checkout's src/
 *   bun dev/paint-bench/bench.ts --ref origin/main    # the view as a ref has it (git archive of src/page)
 *   options: --views 7 --shown 1 --warm 15 --seconds 60
 *
 * It plays a host: one page (port A) framing `--views` module pages (port B, another origin, as the host's
 * modules are), each one session's terminal (`page.tsx`) following a stream the bench's own socket plays
 * (`stream.ts`, every session printing all the time). `--shown` of them are on screen, side by side; the
 * rest are kept as the host keeps a page on a kehikko the person left: same size, opacity 0, no pointer,
 * and told `visible: false` (`watched` false in the view, as every agent module's `Sessions` hands it on).
 *
 * In headed WebKit (Playwright's, `playwright-core`; `bunx playwright install webkit` once), after `--warm`
 * seconds it measures for `--seconds`: CPU time of the browser's WebContent processes and of WindowServer
 * (ps's TIME, so a share of one core over the window, not ps's decaying %CPU), and the WebContent RSS
 * (sampled every 2 s). WindowServer is the whole machine's: run both sides back to back, on a quiet machine
 * (through Queue), and compare. Prints one JSON line.
 */
import { $ } from 'bun'
import { mkdirSync, rmSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { webkit } from 'playwright-core'

import { player, TICK_MS } from './stream.ts'

const args = new Map<string, string>()
for (let i = 2; i < process.argv.length; i += 2) args.set(process.argv[i]!.replace(/^--/, ''), process.argv[i + 1] ?? '')
const VIEWS = Number(args.get('views') ?? 7)
const SHOWN = Number(args.get('shown') ?? 1)
const WARM = Number(args.get('warm') ?? 15)
const SECONDS = Number(args.get('seconds') ?? 60)
const REF = args.get('ref') ?? null

const root = resolve(import.meta.dir, '../..')
const own = join(root, 'src/page/terminal-view.ts')

/* The view measured: this checkout's, or the ref's src/page unpacked under node_modules (so its imports resolve here). */
let view = own
if (REF) {
  const into = join(root, 'node_modules/.paint-bench', REF.replace(/[^\w.-]/g, '_'))
  rmSync(into, { recursive: true, force: true })
  mkdirSync(into, { recursive: true })
  await $`git -C ${root} archive ${REF} src/page | tar -x -C ${into}`
  view = join(into, 'src/page/terminal-view.ts')
}

const built = await Bun.build({
  entrypoints: [join(import.meta.dir, 'page.tsx')],
  target: 'browser',
  minify: true,
  define: { 'process.env.NODE_ENV': '"production"' },
  plugins: [
    {
      name: 'the view measured',
      setup(build) {
        build.onResolve({ filter: /src\/page\/terminal-view\.ts$/ }, () => ({ path: view }))
      },
    },
  ],
})
if (!built.success) throw new AggregateError(built.logs, 'the bench page did not build')
const script = await built.outputs[0]!.text()
const css = await Bun.file(join(root, 'node_modules/@xterm/xterm/css/xterm.css')).text()

/* The module's server: its page, and the session socket, playing the stream to every view. */
const playing = new Set<{ ws: import('bun').ServerWebSocket<{ n: number }>; t: number; play: ReturnType<typeof player> }>()
const module = Bun.serve<{ n: number }, never>({
  port: 0,
  fetch(request, server) {
    const url = new URL(request.url)
    if (url.pathname === '/session') return server.upgrade(request, { data: { n: 0 } }) ? undefined : new Response('no', { status: 400 })
    if (url.pathname === '/app.js') return new Response(script, { headers: { 'content-type': 'text/javascript' } })
    return new Response(
      `<!doctype html><html><head><meta charset="utf-8"><style>${css}html,body,#root{height:100%;margin:0;background:#0a0a0a}</style></head><body><div id="root"></div><script type="module" src="/app.js"></script></body></html>`,
      { headers: { 'content-type': 'text/html' } },
    )
  },
  websocket: {
    message(ws, message) {
      if (typeof message !== 'string') return
      const said = JSON.parse(message) as { watch?: string }
      if (said.watch === undefined) return
      const play = player(Number(said.watch))
      ws.send(new TextEncoder().encode(play.screen()))
      playing.add({ ws, t: 0, play })
    },
    close(ws) {
      for (const one of playing) if (one.ws === ws) playing.delete(one)
    },
  },
})
const ticking = setInterval(() => {
  for (const one of playing) one.ws.send(new TextEncoder().encode(one.play.tick(++one.t)))
}, TICK_MS)

/* The host: the module pages side by side, the hidden ones under the first, as the host keeps a page it left. */
const W = 640
const H = 420
const frames = Array.from({ length: VIEWS }, (_, n) => {
  const on = n < SHOWN
  const style = on
    ? `left:${n * (W + 8)}px;top:0`
    : `left:0;top:0;opacity:0;pointer-events:none`
  return `<iframe src="http://localhost:${module.port}/?n=${n}&visible=${on ? 1 : 0}" style="position:absolute;width:${W}px;height:${H}px;border:0;${style}"${on ? '' : ' inert'}></iframe>`
}).join('')
const host = Bun.serve({
  port: 0,
  fetch: () => new Response(`<!doctype html><html><body style="margin:0;position:relative">${frames}</body></html>`, { headers: { 'content-type': 'text/html' } }),
})

/* CPU seconds so far, and RSS, of each process ps lists whose command matches. */
async function processes(match: RegExp): Promise<{ pid: number; cpu: number; rss: number }[]> {
  const out = await $`ps -Ao pid=,time=,rss=,command=`.text()
  const found: { pid: number; cpu: number; rss: number }[] = []
  for (const line of out.split('\n')) {
    const m = /^\s*(\d+)\s+(\S+)\s+(\d+)\s+(.*)$/.exec(line)
    if (!m || !match.test(m[4]!)) continue
    const parts = m[2]!.split(':').map(Number)
    const cpu = parts.reduce((sum, part) => sum * 60 + part, 0)
    found.push({ pid: Number(m[1]), cpu, rss: Number(m[3]) * 1024 })
  }
  return found
}
const CONTENT = /ms-playwright\/webkit.*(WebContent|WebKitWebProcess)/
const SERVER = /WindowServer/

const browser = await webkit.launch({ headless: false })
try {
  const page = await browser.newPage({ viewport: { width: Math.max(W, SHOWN * (W + 8)), height: H } })
  await page.goto(`http://localhost:${host.port}/`)
  await Bun.sleep(WARM * 1000)

  const cpuOf = (all: { pid: number; cpu: number }[]) => new Map(all.map((one) => [one.pid, one.cpu]))
  const startContent = cpuOf(await processes(CONTENT))
  const startServer = cpuOf(await processes(SERVER))
  const began = performance.now()
  const rss: number[] = []
  while (performance.now() - began < SECONDS * 1000) {
    await Bun.sleep(2000)
    rss.push((await processes(CONTENT)).reduce((sum, one) => sum + one.rss, 0))
  }
  const wall = (performance.now() - began) / 1000
  const used = (start: Map<number, number>, now: { pid: number; cpu: number }[]) =>
    now.reduce((sum, one) => sum + (start.has(one.pid) ? one.cpu - start.get(one.pid)! : 0), 0)
  const content = used(startContent, await processes(CONTENT))
  const server = used(startServer, await processes(SERVER))
  const mb = (bytes: number) => Math.round(bytes / 1024 / 1024)
  console.log(
    JSON.stringify({
      view: REF ?? 'this checkout',
      views: VIEWS,
      shown: SHOWN,
      seconds: Math.round(wall),
      webContentCpuPercent: Math.round((content / wall) * 1000) / 10,
      webContentRssMbAvg: mb(rss.reduce((a, b) => a + b, 0) / rss.length),
      webContentRssMbMax: mb(Math.max(...rss)),
      windowServerCpuPercent: Math.round((server / wall) * 1000) / 10,
    }),
  )
} finally {
  await browser.close()
  clearInterval(ticking)
  module.stop(true)
  host.stop(true)
}
