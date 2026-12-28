// Run with bun dev/storage-check.mjs after compiling the Kit.
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { moduleFile } from 'kehikot-module-protocol'
import { AttachmentConflict } from '../dist/record/belong.js'
import { FILE } from '../dist/record/model.js'
import { recordStorage } from '../dist/record/storage.js'

const ID = 'kehikot.storage-check'
const project = process.argv[2] ?? mkdtempSync(join(tmpdir(), 'record-check-'))
const file = moduleFile(project, ID, FILE)
const { change, readPlaces } = recordStorage({
  ID, IGNORE: 'places.json\n',
  empty: () => ({ version: 1, places: {}, sessions: {} }),
  tidy: value => value,
  DEFAULTS: { folders: [] }, settingsOf: value => value, refusedFolders: () => [],
})

if (process.argv[2]) {
  assert.deepEqual(readPlaces(project).value.sessions, { old: {}, current: {} })
} else {
  assert(change(project, record => { record.sessions.old = {} }).ok)
  assert(change(project, record => { record.sessions.current = {} }, true).ok)
  const before = readFileSync(file, 'utf8')
  assert.equal(change(project, () => { throw new AttachmentConflict() }, true).ok, false)

  // Block the temporary file. Neither the old bytes nor the cached view may change.
  mkdirSync(`${file}.${process.pid}.tmp`)
  assert.equal(change(project, record => { record.sessions = {} }, true).ok, false)
  assert.equal(readFileSync(file, 'utf8'), before)
  assert.deepEqual(readPlaces(project).value.sessions, { old: {}, current: {} })
  const restart = Bun.spawnSync([process.execPath, import.meta.path, project])
  assert.equal(restart.exitCode, 0, restart.stderr.toString())

  writeFileSync(file, '{')
  assert.equal(change(project, () => assert.fail('invalid record reached edit'), true).ok, false)
  assert.equal(readFileSync(file, 'utf8'), '{')
}
