/**
 * The least of a module's port that every class of the Runs core drives: the clock, the log, the module's runs,
 * a run's state and the record. Not about watching, so the classes that come after the watch (viewers, tokens, a
 * run's lifecycle) take the same members through their own ports, each `extends CorePort<R, P>`.
 *
 * Types only: the members are `WatchPort`'s as they were, under the same names and signatures, so a module's port
 * that implements `WatchPort` implements this too. The record's shapes (`Read`, `Written`, `Edit`) and `State` are
 * still `run/watch`'s and are read from there.
 */
export {};
