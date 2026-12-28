import { agentMessageSchema, typedMessages } from 'kehikot-module-protocol';
export function decisionPair(expect, inboxModule, ID, session, first, second, pending) {
    const item = (id) => `${session}:decision:${id}`;
    const code = async (id) => (await pending()).find(row => row.id === item(id)).detail.split(' ')[4];
    const message = agentMessageSchema.parse({
        id: 1, at: new Date().toISOString(), from: { module: inboxModule, name: 'Inbox', person: true, session: null, place: { epic: null, kehikko: null } },
        to: { session: { module: ID, session } }, answers: 'Proceed?', answerItem: { module: ID, id: item(first) }, body: 'Yes',
    });
    return {
        message, code, item,
        async both() {
            expect(first).not.toBe(second);
            for (const row of await pending())
                expect(row.question?.choices).toEqual(['Yes', 'No']);
            expect((await pending()).map(row => row.id).sort()).toEqual([item(first), item(second)].sort());
        },
        async savedChoice() {
            const question = (await pending()).find(row => row.question?.text === 'Which branch?');
            expect(question.question?.choices).toEqual(['Main', 'Release']);
            const choice = question.question.choices[1];
            return { ...message, answers: question.question.text, answerItem: { module: ID, id: question.id }, body: choice };
        },
        answered(rows, outcomes, time) {
            const closed = rows.filter(row => row.id.includes(':decision:'));
            expect(closed.map(row => row.id).sort()).toEqual([item(first), item(second)].sort());
            for (const row of closed) {
                expect(row.state).toBe('done');
                expect(row.session).toBe(session);
                expect(row.question).toBeUndefined();
                expect(row.detail).toBe('answered');
            }
            expect(outcomes).toEqual([{ kind: 'answered', at: time, answer: 'Yes' }, { kind: 'answered', at: expect.any(Number), answer: 'No' }]);
        },
    };
}
export function decisionStepsFor(step, cases) {
    step('I answer a third question by choosing a saved Inbox option after restart', w => cases.get(w).adopted());
    step('I start another task and a report wakes the session', w => cases.get(w).unrelated());
    step('both questions still need me', w => cases.get(w).both());
    step('I answer the first question from the Inbox', w => cases.get(w).inbox());
    step('only the second question needs me after restart', w => cases.get(w).restored());
    step('I reply to the second question by code in chat', w => cases.get(w).reply());
    step('both answers are recorded against their own questions', w => cases.get(w).answered());
    step('neither question reopens when its closure notice expires', w => cases.get(w).expire());
    step('I confirm the second question replaces the first and cancel the second', w => cases.get(w).retire());
    step('the record shows the replacement and cancellation', w => cases.get(w).retired());
}
/** Launch an isolated terminal with a controllable clock and no provider processes. */
export function decisionTerminal(program, screen, now) {
    return {
        program: { ...program, active: async () => ({ known: true, active: [] }) },
        spawn: () => ({ pid: 0, write() { }, resize() { }, kill() { }, onData() { }, onExit() { } }),
        now, port: () => 9, doors: async () => [], place: async () => null,
        screen, every: null, watchEvery: null, meterEvery: null,
    };
}
export async function askForBranch(token, project, remember, answer) {
    remember(token, project);
    return answer('POST', '/mcp', new URLSearchParams({ 'kehikot-place': token }), {
        jsonrpc: '2.0', id: 1, method: 'tools/call',
        params: { name: 'tell_finished', arguments: { event: 'needs-decision', label: 'Which branch?', choices: ['Main', 'Release'] } },
    }, null);
}
/** Record what the real context hook allowed to leave the shell, including empty requests. */
export function decisionDoor(answer, serve) {
    const bodies = [];
    const replies = [];
    const server = serve({
        hostname: '127.0.0.1', port: 0,
        async fetch(request) {
            const url = new URL(request.url);
            const body = await request.text();
            bodies.push(body);
            const reply = await answer(request.method, url.pathname, url.searchParams, body ? JSON.parse(body) : null, request.headers.get('x-module-ticket'));
            const text = reply?.raw ? String(reply.raw.bytes) : null;
            if (text)
                replies.push(text);
            return new Response(text, { status: reply?.status ?? 404 });
        },
    });
    return { server, bodies, replies };
}
export async function checkContextHook(expect, door, options) {
    const { server, bodies, replies } = door;
    try {
        options.prepare(`http://127.0.0.1:${server.port}`);
        for (const prompt of ['Do something else', 'reply tomorrow please', `reply ${await options.code()} No`]) {
            expect(await options.invoke(prompt)).toBe(0);
        }
        expect(bodies[0]).toBe('');
        expect(bodies[1]).toBe('');
        expect(JSON.parse(bodies[2])).toEqual(options.expected);
        expect(replies.at(-1)).toContain('Proceed?');
    }
    finally {
        server.stop(true);
    }
}
/** Persist the third question, deliver an Inbox answer across a restart, and check expiry independently of the record. */
export function decisionLifecycle(options) {
    const { expect, pair, first, second, now, advance, pending, history, chat } = options;
    return {
        async adopted() {
            expect((await options.branch())?.status).toBe(200);
            await options.restart(true);
            await options.checkSaved?.();
            options.receive(await pair.savedChoice());
            await options.flush?.();
            expect(history().at(-1)?.closed).toEqual({ at: now(), kind: 'answered', answer: 'Release' });
        },
        both: pair.both,
        async inbox() {
            advance(60_000);
            await options.deliver();
            await options.restart(true);
        },
        async restored() {
            if (options.checkRestored)
                await options.checkRestored();
            else
                options.receive(pair.message);
            expect((await pending()).map(row => row.id)).toEqual([pair.item(second)]);
            expect((await pending())[0]?.question?.choices).toEqual(['Yes', 'No']);
        },
        async answered() {
            expect(await pending()).toHaveLength(0);
            pair.answered(await options.rows(), history().map(one => one.closed), now());
        },
        async expire() {
            advance(25 * 60 * 60 * 1000);
            await options.restart(false);
            expect((await options.rows()).filter(row => row.id.includes(':decision:'))).toHaveLength(0);
            expect(history().map(one => one.closed?.kind)).toEqual(['answered', 'answered']);
        },
        async retire() {
            await options.beforeRetire?.();
            await chat(`supersede ${await pair.code(first)} ${await pair.code(second)}`);
            await chat(`cancel ${await pair.code(second)}`);
        },
        async retired() {
            await options.flush?.();
            expect(history().map(one => one.closed)).toEqual([{ kind: 'superseded', at: now(), by: second, confirmed: true }, { kind: 'cancelled', at: now() }]);
        },
    };
}
const decisionPlace = () => ({ epic: 'auth', parts: [], kehikko: { key: 'k1a2b3c4' } });
/** Use a fresh transcript and a real terminal, then keep reading decisions from the persisted session. */
export function decisionSession(world, expect, born, readPlaces) {
    const session = world.conversation('Decision');
    const project = world.project;
    const place = decisionPlace();
    expect(born(project, place, session, null).ok).toBe(true);
    const history = () => {
        const read = readPlaces(project);
        if (!read.ok)
            throw new Error(read.error);
        return read.value.sessions[session].decisions;
    };
    async function open(start) {
        const live = await start({ what: 'session', projectPath: project, place, session, cols: 80, rows: 24 }, { output() { }, say() { }, close() { } });
        if ('code' in live)
            throw new Error('why' in live ? String(live.why) : 'Session refused');
        return live;
    }
    return { session, project, history, open };
}
export function askDecision(expect, start, finish, tell, current) {
    return () => {
        start();
        expect(tell('needs-decision', 'Proceed?', ['Yes', 'No'])).toBeTruthy();
        finish();
        return current();
    };
}
/** A terminal with context hooks. Replies use the current server even after the initial terminal is gone. */
export function contextQuestions(options) {
    const { expect, session, project, token, signal, event, runs, clock, history, branch } = options;
    const ask = askDecision(expect, () => signal(event), () => signal('Stop'), (name, text, choices) => runs().tellFinished(token, name, text, choices), options.current);
    const first = options.first ?? ask();
    const second = ask();
    const rows = () => runs().inboxOf(project);
    const pending = async () => (await rows()).filter(row => row.event === 'needs-decision');
    const pair = decisionPair(expect, options.inbox, options.module, session, first, second, pending);
    const { message, code } = pair;
    const chat = (text) => runs().context(event, session, token, text);
    const lifecycle = {
        expect, pair, first, second, chat, pending, history, branch, rows,
        now: () => clock.time, advance: (ms) => { clock.time += ms; },
        async restart(recover) {
            options.restart();
            if (recover)
                runs().know(project);
        },
        async deliver() { expect(runs().deliver(session, typedMessages([message]), [message])).toBe(true); },
        receive: (reply) => runs().received(token, [reply]),
    };
    async function unrelated(includeReport = false) {
        options.type('New task\r');
        signal(event);
        runs().tellFinished(token, 'done', '');
        signal('Stop');
        clock.time += 60_000;
        runs().heardPrompt(session, clock.time);
        await runs().readCutOffs(project, true);
        const report = { ...message, from: { ...message.from, person: false }, body: `reply ${await code(first)} Yes` };
        const framed = typedMessages([report]);
        expect(runs().deliver(session, framed, [report])).toBe(true);
        await chat(framed);
        runs().received(token, [{ ...message, answerItem: undefined }, { ...message, to: { project: true } }, ...(includeReport ? [report] : [])]);
    }
    return { lifecycle, unrelated, first, second, pending, message, code, item: pair.item, chat };
}
export function prepareContextHook(project, token, source, tools) {
    const { join, copyFileSync, mkdirSync, writeFileSync } = tools;
    const hook = join(project, 'context.sh');
    return {
        hook,
        prepare(origin) {
            copyFileSync(source, hook);
            mkdirSync(join(project, 'kehikot'));
            writeFileSync(join(project, 'kehikot', 'token'), token);
            writeFileSync(join(project, 'kehikot', 'origin'), origin);
        },
    };
}
/** Recreating the server must preserve the test clock and reopen only when recovery is requested. */
export async function openQuestions(session, create) {
    const clock = { time: Date.now() };
    const make = () => create(() => clock.time);
    const initial = make();
    const live = await session.open((request, viewer) => initial.open(request, viewer));
    return { ...session, clock, make, initial, live };
}
export function promptHook(session, project, second, execute) {
    return {
        invoke(prompt) {
            return execute(JSON.stringify({ session_id: session, prompt, cwd: project, transcript_path: 'private' }));
        },
        expected: { session_id: session, prompt: `reply ${second.slice(0, 8)} No` },
    };
}
/** A prompt addressed to the second of two identical questions goes through the real shell and HTTP door. */
export async function replyThroughShell(options) {
    const { expect, token, project, session, second, source, code, rememberPlaced, decisionDoor, execute } = options;
    rememberPlaced(token, project);
    const { hook, prepare } = prepareContextHook(project, token, source, options);
    await checkContextHook(expect, decisionDoor(), {
        code: () => code(second), prepare,
        ...promptHook(session, project, second, input => execute(hook, input)),
    });
}
