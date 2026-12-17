import { expect, test } from 'bun:test'

/*
 * The preload (test/setup.ts) leaves no variable a running Kehikot app hands the programs it starts: a test that
 * read one would talk to the person's app. Run from inside a Kehikot session, this is what holds that.
 */
test('no variable of a running app reaches a test', () => {
  expect(Object.keys(process.env).filter((name) => name.startsWith('KEHIKOT_') || name.startsWith('KEHIKKO_'))).toEqual([])
})
