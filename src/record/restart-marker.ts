import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'

import { placedGuardsSchema, type PlacedGuard } from 'kehikot-module-protocol'

interface MarkerStore {
  read(file: string): string | null
  write(file: string, boot: string): void
}

function replace(file: string, text: string): void {
  mkdirSync(dirname(file), { recursive: true, mode: 0o700 })
  const temporary = `${file}.${process.pid}.tmp`
  writeFileSync(temporary, text, { mode: 0o600 })
  renameSync(temporary, file)
}

const disk: MarkerStore = { read: (file) => readFileSync(file, 'utf8'), write: replace }

/** One boot per module instance. Each session supplies its own marker path. */
export function restartMarker(store: MarkerStore = disk) {
  const BOOT = `${process.pid}-${Date.now()}`
  function restartedSince(file: string, boot = BOOT): boolean {
    let before: string | null = null
    try {
      before = store.read(file)?.trim() || null
    } catch {
      /* Never marked. */
    }
    if (before === boot) return false
    try {
      store.write(file, boot)
    } catch {
      /* An old marker will be retried on the next prompt. */
    }
    return before !== null
  }
  return { BOOT, restartedSince }
}

/**
 * Kehikot's stable address for module `id` (`http://127.0.0.1:<host port>/m/<id>`), read from a
 * session's doors: the host writes them there when its stable addresses are on, and that address
 * follows the module to whatever port it bound after a restart. Null when no door is written that
 * way (the addresses are off, or an older host): the hooks then ask the registration and the origin.
 */
export function stableAddress(doors: readonly { url: string }[], id: string): string | null {
  for (const door of doors) {
    try {
      const url = new URL(door.url)
      if (url.protocol === 'http:' && url.hostname === '127.0.0.1' && /^\/m\/[^/]+\//.test(url.pathname)) return `${url.origin}/m/${id}`
    } catch {
      /* Not an address. */
    }
  }
  return null
}

/**
 * The guards last handed for a session, kept on disk beside what it was told, so a module that
 * restarted while the host is still away does not take "no answer" for "no guards". Read back as
 * old (`at: 0`): the host is asked first, and these are used only when it does not answer. Never throws.
 */
export function writeKeptGuards(file: string, guards: readonly PlacedGuard[]): void {
  try {
    replace(file, JSON.stringify(guards))
  } catch {
    /* Kept in memory only. */
  }
}

export function readKeptGuards(file: string): { at: number; guards: PlacedGuard[] } | null {
  try {
    const guards = placedGuardsSchema.parse(JSON.parse(readFileSync(file, 'utf8'))) as PlacedGuard[]
    return { at: 0, guards }
  } catch {
    return null
  }
}
