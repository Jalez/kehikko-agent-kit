import { type Manifest } from 'kehikot-module-protocol';
export declare const DELIVER_PATH = "/api/delivery/deliver";
export declare function adoption(prefix: '/' | '$'): string;
export declare function conversationHelp(display: string, prefix: '/' | '$', o?: {
    first?: string;
    instructions?: string[];
    reply?: string;
    rules?: string[];
    summary?: string;
}): {
    summary: string;
    sections: {
        title: string;
        points: string[];
    }[];
};
export declare function sessionGuidance(opening: string, placement?: string): string;
export declare function terminalGuidance(program: string, placement?: string): string;
interface Program {
    name: string;
    program: string;
}
/** The page is a terminal. Hovering must not resize its PTY, and a module
 * update must wait for live sessions. Providers declare their own read-only
 * guarantees, skill installation and optional machine setup independently. */
export declare function agentManifest(o: Program & {
    id: string;
    display: string;
    version: string;
    icon: string;
    summary: string;
    agentSays?: string;
    guidance: string;
    help: ReturnType<typeof conversationHelp>;
    intro: unknown;
    notices: string;
    events: unknown;
    settings: unknown;
    agentSessions: {
        loadsSkills: true;
        installsSkills?: true;
        skillPrefix: '/' | '$';
    };
    reads: string;
    delivery: Program;
    adopt: string;
    setup?: Program & {
        cli: string;
    };
}): Manifest;
export {};
