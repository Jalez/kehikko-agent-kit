/*
 * No check may reach a person's running app: a session leaks the variables that name it (KEHIKOT_*, and the
 * desktop shell's KEHIKKO_*), so the protocol's shared preload drops them before anything is loaded, as every
 * module's does (protocol 2.104.0, older than this package's floor).
 */
import 'kehikot-module-protocol/testing/setup'
