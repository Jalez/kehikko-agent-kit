import { type HostChanges, type AgentMessage, type EverywhereSkill, type KehikkoSkill, type PlacedGuard, type AbsentModule, type SessionModule, type NoticeBoard } from 'kehikot-module-protocol';
export interface SessionDoor {
    module: string;
    name: string;
    url: string;
    transport: 'http' | 'sse';
}
/**
 * The doors a session is given: every one on the stable address of the host that started this
 * module (`stableDoors`, protocol 2.95.0), whatever address it was handed with — another host's, a
 * module's own port — and the ones that name no module dropped. No starting host: as handed.
 */
export declare function onStartingHost(doors: readonly SessionDoor[], host: string | null, token: string): SessionDoor[];
/** What the host is asked: this module issued `token` for a conversation in a project, on a kehikko. */
export interface DoorsAsked {
    projectPath: string;
    projectId: string | null;
    token: string;
    /** The kehikko's key, or null. */
    kehikko: string | null;
    /**
     * Whether the session's unread messages are asked for, and so counted delivered (protocol 2.41.0).
     * Only the ask that hands them to the session says true (context.ts). Absent: false — an ask for its doors, its
     * guards or its skills throws the rest of the answer away, and messages counted delivered there were never seen.
     */
    messages?: boolean;
    /**
     * Whether the project's notice board is asked for (protocol 2.114.0). True only for an ask whose
     * answer is said: the session's notes at a start and a prompt, and a subagent's. A board handed
     * counts what the session's work met (`met`) as said, so an ask that says nothing (a spawn, a guard
     * lookup) never asks for it. Absent: not asked.
     */
    notices?: boolean;
}
/**
 * One container on a session's kehikko, as the host lists it beside the doors (`modules` in the
 * answer to `POST /host/place`, the protocol's `SessionModule`): its module, name, one line, what it
 * says to agents (`says`, protocol 2.36.0), the name of its door in the session's config (null for
 * none) and the skills it offers there. The words are the module's: text to read.
 */
export type ModuleOn = SessionModule;
/**
 * What the host answers for a session's place: its doors, the modules on its kehikko, and the
 * installed ones absent from it that say something there (protocol 2.36.0) — each null from a host
 * too old to say.
 */
export interface HostPlace {
    doors: SessionDoor[];
    modules: ModuleOn[] | null;
    absent: AbsentModule[] | null;
    /**
     * The skills the host keeps for every conversation (protocol 2.23.0), for this module to give
     * its sessions (their own `skills/`). Null from a host too old to say, or a list that did not parse.
     */
    everywhere: EverywhereSkill[] | null;
    /**
     * The session's unread messages from other agent sessions (protocol 2.41.0), handed for its notes and
     * now counted delivered; null from a host that keeps none — then the door offers no message tools.
     */
    messages: AgentMessage[] | null;
    /** How many more unread wait; handed at the next ask. */
    messagesMore: number;
    /**
     * The skills the person wrote for the session's kehikko (protocol 2.53.0), each with its SKILL.md:
     * written into the session's own `skills/` at its start (`sessionKit`), said in its notes. Null or
     * absent from a host too old to say, or a place with no kehikko.
     */
    kehikkoSkills?: KehikkoSkill[] | null;
    /**
     * The guards of the modules placed on the session's kehikko (protocol 2.61.0): what its shell
     * commands, and its subagents', are held to (the plugin's `tool.execute.before`, `guard` in
     * context.ts). Null from a host too old to say.
     */
    guards?: PlacedGuard[] | null;
    /**
     * Kehikot's own changes for agents (protocol 2.62.0): said once to a session started before an
     * update, with each module's (`version`, `changes` on `modules`). Null from a host too old to say.
     */
    host?: HostChanges | null;
    /**
     * The project's notice board for this session (protocol 2.114.0), when it was asked for
     * (`DoorsAsked.notices`): said in its notes as quoted text, and nothing here acts on one. Null when
     * the host handed none (an older one, or the person turned it off).
     */
    notices?: NoticeBoard | null;
}
export interface HostOptions {
    env: Record<string, string | undefined>;
    fetch?: typeof fetch;
    timeoutMs?: number;
}
/**
 * Ask the host for a session's doors and the modules on its kehikko (`POST /host/place`). Null
 * when no host answers or it refuses. Asked again with the same token, it is the kehikko as it is
 * now: what `context.ts` tells a running session changed.
 */
export declare function hostPlace(moduleId: string, asked: DoorsAsked, options: HostOptions): Promise<HostPlace | null>;
/** The kehikko's own skills in a host's answer (protocol 2.53.0): each that parses, or null when the host did not say. */
export declare function kehikkoSkillsOf(raw: unknown): KehikkoSkill[] | null;
/** Kehikot's own changes for agents in a host's answer (protocol 2.62.0), or null when it did not say or they do not parse. */
export declare function hostChangesOf(raw: unknown): HostChanges | null;
/** Ask the host for a session's doors (`POST /host/place`). Null when no host answers or it refuses: the session then starts exactly as it did before. */
export declare function hostDoors(moduleId: string, asked: DoorsAsked, options: HostOptions): Promise<SessionDoor[] | null>;
/** Bind each module's own identity once. Read the environment at call time. */
export declare function sessionDoors(moduleId: string, name: string, environment: () => HostOptions['env']): {
    withOwnDoor: (doors: readonly SessionDoor[] | null, host: string | null, token: string) => SessionDoor[] | null;
    hostOrigins: (env?: Record<string, string | undefined>) => string[];
    launchKey: (env?: Record<string, string | undefined>) => string | null;
    hostPlace: (asked: DoorsAsked, options?: Partial<HostOptions>) => Promise<HostPlace | null>;
    hostDoors: (asked: DoorsAsked, options?: Partial<HostOptions>) => Promise<SessionDoor[] | null>;
};
export declare function serverName(name: string): string;
/** Only the module supplies the file operation and path. */
export declare function configRemover(remove: (file: string, options: {
    force: true;
}) => void): (file: string | null) => void;
