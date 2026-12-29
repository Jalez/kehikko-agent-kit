/**
 * "There are moments when you stop being able to type in Codex." The drive that would have caught it: the real
 * `TerminalView` in WebKit and Chromium, in front of a stand-in module server that keeps every key it is sent,
 * put through each kind of interruption a person meets. After each one, it types into the session, and before the
 * connection is back as well where a person could. It fails if any key is lost, sent twice, or out of order, or
 * if the screen looks live while the view is away.
 *
 *   bun dev/input-drive/drive.ts            # both engines; --engine webkit|chromium for one; --headless false to watch
 *   bun dev/input-drive/drive.ts --ref origin/main   # the view as a ref has it (git archive of src/page)
 *
 * The interruptions, as each one reaches the view's socket:
 *  - the front dropped it (`could not hold the connection`, EMFILE): the socket is cut, the server keeps running;
 *  - the module restarted: the server is gone for 2 s, then listens again on the same port;
 *  - the host restarted: the page is loaded again;
 *  - a space switch: the view is hidden and shown again, its socket kept;
 *  - sleep and resume: the window is hidden, the server is away for 8 s, then the window is shown again.
 *
 * Playwright's browsers once: `bunx playwright-core install webkit chromium` (or CHROME_PATH=<a Chrome> for Chromium).
 * Run it through Queue.
 */
import { $ } from 'bun'
import { mkdirSync, rmSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { chromium, webkit, type Page } from 'playwright-core'

const args = new Map<string, string>()
for (let i = 2; i < process.argv.length; i += 1) {
  const name = process.argv[i]!.replace(/^--/, '')
  const value = process.argv[i + 1]
  if (value === undefined || value.startsWith('--')) args.set(name, 'true')
  else {
    args.set(name, value)
    i += 1
  }
}
const HEADLESS = args.get('headless') !== 'false'
const ENGINES = args.has('engine') ? [args.get('engine')!] : ['webkit', 'chromium']

const root = resolve(import.meta.dir, '../..')
const REF = args.get('ref') ?? null
/* The view driven: this checkout's, or the ref's src/page unpacked under node_modules (so its imports resolve here). */
let view = join(root, 'src/page/terminal-view.ts')
if (REF) {
  const into = join(root, 'node_modules/.input-drive', REF.replace(/[^\w.-]/g, '_'))
  rmSync(into, { recursive: true, force: true })
  mkdirSync(into, { recursive: true })
  await $`git -C ${root} archive ${REF} src/page | tar -x -C ${into}`
  view = join(into, 'src/page/terminal-view.ts')
}
const built = await Bun.build({
  entrypoints: [join(import.meta.dir, 'page.tsx')],
  target: 'browser',
  define: { 'process.env.NODE_ENV': '"production"' },
  plugins: [
    {
      name: 'the view driven',
      setup(build) {
        build.onResolve({ filter: /src\/page\/terminal-view\.ts$/ }, () => ({ path: view }))
      },
    },
  ],
})
if (!built.success) throw new AggregateError(built.logs, 'the drive page did not build')
const script = await built.outputs[0]!.text()
const css = await Bun.file(join(root, 'node_modules/@xterm/xterm/css/xterm.css')).text()
const html = `<!doctype html><html><head><meta charset="utf-8"><style>${css}html,body,#root{height:100%;margin:0;background:#0a0a0a}</style></head><body><div id="root"></div><script type="module" src="/app.js"></script></body></html>`

/* ---- the stand-in module server: its page, and the session socket, which keeps every key ---- */
type Socket = import('bun').ServerWebSocket<{ opened: boolean }>
let got = ''
const live = new Set<Socket>()
let port = 0
let server: ReturnType<typeof Bun.serve<{ opened: boolean }, never>> | null = null
function listen() {
  server = Bun.serve<{ opened: boolean }, never>({
    port,
    fetch(request, s) {
      const url = new URL(request.url)
      if (url.pathname === '/session') return s.upgrade(request, { data: { opened: false } }) ? undefined : new Response('no', { status: 400 })
      if (url.pathname === '/app.js') return new Response(script, { headers: { 'content-type': 'text/javascript' } })
      return new Response(html, { headers: { 'content-type': 'text/html' } })
    },
    websocket: {
      open(ws) {
        live.add(ws)
      },
      message(ws, message) {
        if (typeof message !== 'string') return
        const said = JSON.parse(message) as { watch?: string; d?: string }
        if (!ws.data.opened) {
          /* The opening frame: the session it is, and the screen as it stands. */
          ws.data.opened = true
          ws.send(JSON.stringify({ session: 'drive', exists: true }))
          ws.send(new TextEncoder().encode(`\x1b[2J\x1b[Hdrive> ${got.replace(/\r/g, ' ')}`))
          return
        }
        if (typeof said.d === 'string') {
          got += said.d
          /* The program echoes what it is typed, as a prompt does. */
          ws.send(new TextEncoder().encode(said.d === '\r' ? '\r\ndrive> ' : said.d))
        }
      },
      close(ws) {
        live.delete(ws)
      },
    },
  })
  port = server.port ?? port
}
listen()
/* Called inside the interruptions as well; a function, so TypeScript does not narrow `server` away. */
const halt = () => server?.stop(true)

const sleep = (ms: number) => new Promise((done) => setTimeout(done, ms))
async function until(test: () => boolean | Promise<boolean>, ms: number) {
  const end = Date.now() + ms
  while (Date.now() < end) {
    if (await test()) return true
    await sleep(100)
  }
  return test()
}

const failures: string[] = []
const results: string[] = []
const check = (ok: boolean, line: string) => {
  results.push(`${ok ? 'ok  ' : 'FAIL'} ${line}`)
  if (!ok) failures.push(line)
}

/* What the view says over its screen while it is away. */
const saysAway = (page: Page) => page.evaluate(() => Boolean(document.querySelector('[data-reconnecting]')))
const attached = () => [...live].some((ws) => ws.data.opened)
/* Typed as a person types: into the terminal, which has the keyboard. */
async function type(page: Page, text: string) {
  await page.keyboard.type(text, { delay: 15 })
}
async function ready(page: Page) {
  await page.waitForSelector('.xterm-helper-textarea', { timeout: 30_000 })
  await until(attached, 10_000)
  await page.click('.xterm')
}

let n = 0
/** Typed after the interruption, and in its gap when `gap`: all of it reaches the session once, in order. */
async function after(page: Page, engine: string, kind: string, cut: () => Promise<void>, back: () => Promise<void>, gap: boolean) {
  n += 1
  const before = got
  const during = gap ? `gap${n} ` : ''
  const then = `after${n}\r`
  await cut()
  if (gap) {
    const away = await until(() => saysAway(page), 3_000)
    check(away, `${engine} · ${kind}: the view says it is reconnecting while away, not a screen that looks live`)
    await type(page, during)
  }
  await back()
  const backAgain = await until(async () => attached() && !(await saysAway(page)), 15_000)
  check(backAgain, `${engine} · ${kind}: attached again by itself, nothing pressed`)
  await type(page, then)
  const expected = before + during + then
  await until(() => got.length >= expected.length, 5_000)
  await sleep(300)
  check(got === expected, `${engine} · ${kind}: every key once, in order (${JSON.stringify(got.slice(before.length))}, wanted ${JSON.stringify(during + then)})`)
  got = expected
}

for (const engine of ENGINES) {
  const kind = engine === 'chromium' ? chromium : webkit
  const browser = await kind.launch({ headless: HEADLESS, ...(engine === 'chromium' && process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {}) })
  try {
    const context = await browser.newContext({ viewport: { width: 900, height: 500 } })
    const page = await context.newPage()
    page.on('pageerror', (error) => failures.push(`${engine}: the page threw: ${error.message}`))
    got = ''
    await page.goto(`http://localhost:${port}/`)
    await ready(page)
    /* xterm 6 sends A-Z on keypress. WebKit can also insert those keys into its helper
       textarea. A later IME replacement must never send that history to the program. */
    const area = page.locator('.xterm-helper-textarea')
    const burst = 'ABCD'.repeat(40)
    await page.keyboard.down('Shift')
    for (const letter of burst) await page.keyboard.press('Key' + letter)
    await page.keyboard.down('KeyZ')
    await page.keyboard.down('KeyZ')
    await page.keyboard.up('KeyZ')
    await page.keyboard.up('Shift')
    await page.keyboard.press('Backspace')
    await page.keyboard.press('KeyX')
    const edited = burst + 'ZZ\x7fx'
    await until(() => got.length >= edited.length, 3000)
    check(got === edited, engine + ' · held Shift across wraps, repeat, release and edit')
    check(await area.inputValue() === '', engine + ' · no sent capitals retained in the helper')
    /* Simulate the 229 fallback, including a same-length correction if stale text remains.
       Playwright does not operate the system input method or toggle physical Caps Lock. */
    await area.evaluate((el: HTMLTextAreaElement) => {
      el.dispatchEvent(new KeyboardEvent('keydown', { keyCode: 229, bubbles: true }))
      el.setRangeText('É', Math.max(0, el.value.length - 1), el.value.length, 'end')
      el.dispatchEvent(new InputEvent('input', { inputType: 'insertReplacementText', data: 'É', bubbles: true }))
    })
    await until(() => got.length > edited.length, 3000)
    check(got === edited + 'É', engine + ' · replacement sends only the new character')
    await page.keyboard.press('Shift+Enter')
    await area.evaluate((el: HTMLTextAreaElement) => {
      el.dispatchEvent(new KeyboardEvent('keydown', { key: 'Q', code: 'KeyQ', keyCode: 81, modifierCapsLock: true }))
      el.dispatchEvent(new KeyboardEvent('keypress', { key: 'Q', charCode: 81, modifierCapsLock: true }))
      el.dispatchEvent(new KeyboardEvent('keyup', { key: 'Q', code: 'KeyQ', keyCode: 81, modifierCapsLock: true }))
      el.dispatchEvent(new CompositionEvent('compositionstart'))
      el.dispatchEvent(new CompositionEvent('compositionupdate', { data: '語' }))
      el.value += '語'
      el.dispatchEvent(new CompositionEvent('compositionend', { data: '語' }))
    })
    await sleep(100)
    await area.evaluate((el) => {
      const clipboardData = new DataTransfer()
      clipboardData.setData('text/plain', 'XYZXYZ')
      const paste = new Event('paste', { bubbles: true, cancelable: true })
      Object.defineProperty(paste, 'clipboardData', { value: clipboardData })
      el.dispatchEvent(paste)
    })
    await page.keyboard.press('Enter')
    await sleep(250)
    check(got.endsWith('É\rQ語XYZXYZ\r'), engine + ' · Shift+Enter, Caps Lock events, composition and repeated paste')
    got = ''
    await type(page, 'hello\r')
    await until(() => got === 'hello\r', 5_000)
    check(got === 'hello\r', `${engine}: a person types into the session (${JSON.stringify(got)})`)

    await after(
      page,
      engine,
      'the front dropped the socket',
      async () => {
        for (const ws of live) ws.terminate()
      },
      async () => {},
      true,
    )

    await after(
      page,
      engine,
      'the module restarted',
      async () => {
        halt()
      },
      async () => {
        await sleep(2_000)
        listen()
      },
      true,
    )

    await after(
      page,
      engine,
      'the host restarted (the page loaded again)',
      async () => {
        await page.reload()
      },
      async () => {
        await ready(page)
      },
      false,
    )

    await after(
      page,
      engine,
      'a space switch (hidden, then shown again)',
      async () => {
        await page.evaluate(() => window.postMessage({ type: 'drive.shown', shown: false }, '*'))
        await sleep(500)
      },
      async () => {
        await page.evaluate(() => window.postMessage({ type: 'drive.shown', shown: true }, '*'))
        await sleep(300)
      },
      false,
    )

    await after(
      page,
      engine,
      'sleep and resume (window hidden, server away 8 s)',
      async () => {
        await page.evaluate(() => {
          Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' })
          document.dispatchEvent(new Event('visibilitychange'))
        })
        halt()
      },
      async () => {
        await sleep(8_000)
        listen()
        await page.evaluate(() => {
          delete (document as unknown as Record<string, unknown>).visibilityState
          document.dispatchEvent(new Event('visibilitychange'))
        })
      },
      true,
    )
  } catch (error) {
    failures.push(`${engine}: the drive broke: ${(error as Error)?.stack ?? error}`)
  } finally {
    await browser.close()
  }
}
halt()

for (const line of results) console.log(line)
if (failures.length) {
  console.log(`\n${failures.length} failure(s):\n  ${failures.join('\n  ')}`)
  process.exit(1)
}
console.log(`\nevery key reached the session once, in order, after every interruption, in ${ENGINES.join(' and ')}`)
