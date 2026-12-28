import { MANIFEST_KIND, PROTOCOL, manifestSchema } from 'kehikot-module-protocol';
export const DELIVER_PATH = '/api/delivery/deliver';
export function adoption(prefix) {
    return `Type ${prefix}kehikot-here in it, when it runs in the folder of a project in Kehikot; from any other folder call set_my_place on the kehikko door.`;
}
export function conversationHelp(display, prefix, o = {}) {
    return {
        summary: o.summary ?? `A terminal holding the ${display} session that belongs to the place you are on: this project, the space you are in and this kehikko.`,
        sections: [
            {
                title: 'What it shows',
                points: [
                    o.first ?? `${display} itself, in a terminal, for the place on screen: the project, the space picked in the bar and this kehikko.`,
                    'The footer says what the conversation is doing (Working, Needs you or Finished), how full its context is, and holds Compact and Clear.',
                    'In a container too small for a terminal, a tile: a ring for what the session is doing, and its title. Press it to see the session large; Answer replies to a waiting question in your words.',
                    'A new conversation it starts for a place becomes that place’s own by itself once you say something in it, at any size, the tile included. A bar says so while nothing is connected yet.',
                ],
            },
            {
                title: 'How to use it',
                points: [
                    ...(o.instructions ?? [
                        'Type in the session as you would anywhere. Pick another space or another kehikko, and the session kept for that place opens.',
                        'The Conversation chooser in the View menu lists this kehikko’s own conversation and the others here, with what each is doing; choose one to resume it, or New conversation, or Disconnect this conversation.',
                    ]),
                    `Type ${prefix}kehikot-here only in a conversation started elsewhere (a terminal, a background job) to connect it to the kehikko on screen. Copy ${prefix}kehikot-here, in the footer, copies it for you.`,
                    'When a session asks you something, or a turn ended, Kehikot’s Inbox tells you. Go to it there brings you to the conversation, at the question where it can; answer it in the session.',
                    'The module’s settings in Kehikot hold its choices, such as resuming conversations that a restart cut off.',
                ],
            },
            {
                title: 'What agents can do',
                points: [
                    'sessions lists which sessions belong to which place, and whether each is working, waiting for you or finished.',
                    o.reply ?? 'tell_finished says how a turn ended: done, research, or a decision for you, asked in its reply; the Inbox tells you, and you answer in the session.',
                    'send_message and read_messages let the sessions in a project write to each other. A message is typed into the receiving session, quoted as its sender’s.',
                ],
            },
            {
                title: 'Rules',
                points: [
                    'The session is yours. No agent can type into it as you, start one or end one; another session’s message is typed in marked as theirs.',
                    'A message is never typed into a session waiting for your answer, or with something typed and not sent: it waits.',
                    `${display} keeps its own conversations. Which place each belongs to is kept in the project’s .kehikot folder.`,
                    ...(o.rules ?? []),
                ],
            },
        ],
    };
}
export function sessionGuidance(opening, placement = '') {
    return opening
        + 'start one or end one. Call `sessions` with the project path to see which sessions belong to which place — '
        + 'their first prompt, when each was last active, and whether a running one is working, waiting for its person '
        + 'or finished — before starting work that one of them may already hold.' + placement + ' Call `sessions` with `place` to be told '
        + 'in words what a place holds.';
}
export function terminalGuidance(program, placement = '') {
    return sessionGuidance(`A person on this canvas has ${program} session open in a terminal, kept for exactly the space and the `
        + 'kehikko in front of them. It is theirs: they type in it, and nothing here lets you type into it, ', placement);
}
/** The page is a terminal. Hovering must not resize its PTY, and a module
 * update must wait for live sessions. Providers declare their own read-only
 * guarantees, skill installation and optional machine setup independently. */
export function agentManifest(o) {
    const slug = o.name.toLowerCase();
    return manifestSchema.parse({
        kind: MANIFEST_KIND,
        protocol: PROTOCOL,
        id: o.id,
        name: o.name,
        icon: o.icon,
        version: o.version,
        // Raise only for an incompatible change to the stored places format.
        dataVersion: 1,
        summary: o.summary,
        tags: ['agents', 'code'],
        ...(o.agentSays !== undefined && { agentSays: o.agentSays }),
        guidance: o.guidance,
        help: o.help,
        intro: o.intro,
        entry: '/app',
        modes: [
            { id: slug, label: o.name, scope: 'epic', scopeSays: `the ${o.name} sessions kept for the open space, at any depth` },
            { id: `${slug}-project`, label: `${o.name} (project)`, scope: 'project', scopeSays: `the ${o.name} sessions kept for the project itself, its root space` },
        ],
        mcp: {
            url: '/mcp',
            transport: 'http',
            as: `kehikko-${slug}`,
            about: `Which ${o.display} sessions a person keeps for which place, and whether one is working, waiting or finished;`
                + ' tell_finished says how a turn ends: done, a decision, or research.',
        },
        extensions: { emits: [o.notices], consumes: [] },
        partless: 'A conversation belongs to the space it was started in, at any depth; picking sub-spaces does not make another place.',
        shows: ['agent-session'],
        events: o.events,
        holds: ['live-sessions'],
        reveal: 'over',
        declares: {
            protocol: `>=${PROTOCOL} <${PROTOCOL + 1}`,
            uses: ['events:emit', 'activity:report', 'agents:message', 'view:expand', 'state:keep', 'services:read', 'steps:record', 'spaces:read', 'content:report'],
            agentSessions: o.agentSessions,
            storage: true,
            prompt: false,
            settings: o.settings,
        },
        health: '/healthz',
        services: {
            'conversations.finder': { name: o.name, program: o.program, find: '/api/conversations/find', bring: '/api/conversations/bring' },
            'agent.tasks': {
                name: o.name,
                program: o.program,
                start: '/api/tasks/start',
                view: '/app?session={session}',
                stop: '/api/tasks/stop',
                takes: ['folder', 'prepare'],
                reads: o.reads,
            },
            'agent.delivery': { ...o.delivery, deliver: DELIVER_PATH, adopt: o.adopt },
            ...(o.setup && { 'agent.setup': o.setup }),
        },
    });
}
