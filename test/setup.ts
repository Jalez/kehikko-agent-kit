import { GlobalRegistrator } from '@happy-dom/global-registrator'

/*
 * No test may reach a person's running app: a session leaks KEHIKOT_* variables that name it, so they
 * go before anything is loaded. (The protocol's own preload does this, and is newer than the floor.)
 */
for (const name of Object.keys(process.env)) if (name.startsWith('KEHIKOT_')) delete process.env[name]

GlobalRegistrator.register()

/* React's own switch for "this is a test, effects may be flushed on demand". */
;(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true
