import { doorCarriesPlace, sessionNotes, subagentNotes } from 'kehikot-module-protocol';
/** Only names belonging to the same place can be inherited from the launch. */
export function named(key, places, started, placeAt, placeKey) {
    const read = placeAt(places, key);
    /* The kehikko it was started on, when the record has none beside the space's key yet. */
    const place = read && read.kehikko === null && placeKey(started) === key ? { ...read, kehikko: started.kehikko } : read;
    if (!place)
        return null;
    const entry = Object.hasOwn(places.places, key) ? places.places[key] : undefined;
    const same = placeKey(started) === key;
    return {
        ...place,
        ...(entry?.kehikko?.name || (same && started.kehikkoName) ? { kehikkoName: entry?.kehikko?.name || started.kehikkoName } : {}),
        ...(same && started.partNames ? { partNames: started.partNames } : {}),
    };
}
export function notesPlace(projectPath, place) {
    const kehikko = place.kehikko ? ('key' in place.kehikko ? place.kehikko.key : String(place.kehikko.id)) : null;
    return {
        project: projectPath,
        epic: place.epic,
        parts: place.parts.map((id, i) => ({ id, ...(place.partNames?.[i] ? { name: place.partNames[i] } : {}) })),
        kehikko: kehikko ? { key: kehikko, ...(place.kehikkoName ? { name: place.kehikkoName } : {}) } : null,
        ...(place.space?.length ? { space: place.space.map((step) => ({ ...step })) } : {}),
    };
}
/** Resolve the issued token before consulting the provider's current filing policy. */
export function whereNow(session, token, needs, projectRoot, currentPlace) {
    const started = needs.startedOf(token);
    if (!started)
        return null;
    const root = projectRoot(started.projectPath);
    if (!root.ok)
        return null;
    const projectPath = root.value;
    const place = currentPlace(projectPath, session, started);
    if (!place)
        return null;
    const kehikko = place.kehikko && 'key' in place.kehikko ? place.kehikko.key : null;
    return { projectPath, started, place, kehikko };
}
/** The main conversation alone receives messages and notices. */
export function conversationNotes(input) {
    const { projectPath, session, token, needs, SELF, place, key, kehikko, answer, hostDoor, readSettings, held, event, told } = input;
    return sessionNotes({
        place: place ? notesPlace(projectPath, place) : null,
        /* A kehikko this record names only by its old row number was not asked about: its modules are read_canvas's to say. */
        modules: place?.kehikko && !kehikko ? null : (answer?.modules ?? null),
        absent: answer?.absent ?? null,
        hostDoor,
        self: SELF,
        connected: needs.doorsOf(token),
        key,
        /* Unread messages from other agent sessions, handed by the host and now delivered (protocol 2.41.0). */
        messages: answer?.messages ?? null,
        messagesMore: answer?.messagesMore ?? 0,
        /* Only a door that carries the token lists the message tools; one without is told so, and how to get them (protocol 2.66.0). */
        messaging: answer?.messages ? { session, listed: doorCarriesPlace(needs.doorsOf(token), SELF) } : null,
        /* The person's standing permission to act on messages (protocol 2.43.0), this project's setting. */
        actOnMessages: readSettings(projectPath).actOnMessages,
        /* The skills it has (protocol 2.44.0): unknown without its folder, then the host's lists are said as they are. */
        holds: held(),
        /* The skills the person wrote for this kehikko (protocol 2.53.0): installed at the start; one added since is said with where to read it. */
        kehikkoSkills: place?.kehikko && !kehikko ? null : (answer?.kehikkoSkills ?? null),
        /* Kehikot's own changes for agents (protocol 2.62.0); each module's are on it in `modules`. Said once after an update. */
        host: answer?.host ?? null,
        /* The project's notice board (protocol 2.114.0): what other sessions and the person say is true there now, quoted, to read. Whole at a start, then each change once. */
        board: answer?.notices ?? null,
    }, event === 'SessionStart' ? 'start' : 'prompt', told);
}
export function checkedEvent(asked, events, program, pattern) {
    const event = events.find((one) => one === asked.event);
    const { session, token } = asked;
    if (!event || !program.isId(session) || !token || !pattern.test(token))
        return null;
    return { event, session, token };
}
export async function mainContext(projectPath, projectId, token, needs, place, placeKey) {
    const key = place ? placeKey(place) : null;
    const kehikko = place?.kehikko && 'key' in place.kehikko ? place.kehikko.key : null;
    const answer = place ? await needs.host({ projectPath, projectId, token, kehikko, messages: true, notices: true }).catch(() => null) : null;
    const hostDoor = answer?.doors.find((door) => door.module === 'kehikko')?.name ?? null;
    return { place, key, kehikko, answer, hostDoor };
}
export function childNotes(projectPath, place, unread, answer, SELF, held, history) {
    /* What the session was last told: what changed since then is said to the subagent too (protocol 2.62.0). Nothing is written. */
    return subagentNotes({
        place: notesPlace(projectPath, place),
        modules: unread ? null : (answer?.modules ?? null),
        absent: answer?.absent ?? null,
        hostDoor: answer?.doors.find((door) => door.module === 'kehikko')?.name ?? null,
        self: SELF,
        holds: held(),
        kehikkoSkills: unread ? null : (answer?.kehikkoSkills ?? null),
        /* Kehikot's own changes for agents (protocol 2.62.0), told to a subagent as to its session. */
        host: answer?.host ?? null,
        /* The project's notice board (protocol 2.114.0): a subagent edits files too. Nothing is kept as told. */
        board: answer?.notices ?? null,
    }, answer?.guards ?? null, history());
}
/** A guard lookup never consumes the session's unread messages. Null means no reliable decision. */
export async function sessionGuards(token, needs, freshMs, locate) {
    const now = needs.now?.() ?? Date.now();
    const kept = needs.keptGuards(token);
    let guards = kept && now - kept.at < freshMs ? kept.guards : null;
    if (guards === null) {
        const where = locate();
        const answer = where ? await needs.host({ projectPath: where.projectPath, projectId: where.started.projectId, token, kehikko: where.kehikko, messages: false }).catch(() => null) : null;
        /* The session has a place, the host did not answer (Kehikot restarting) and nothing was kept: not known, so not "no guards". The plugin asks again. */
        if (where && !answer && !kept)
            return null;
        guards = answer ? (answer.guards ?? []) : (kept?.guards ?? []);
        needs.keepGuards(token, guards);
    }
    return guards;
}
export function launchOf(token, needs, projectRoot) {
    const started = needs.startedOf(token);
    if (!started)
        return null;
    const root = projectRoot(started.projectPath);
    return root.ok ? { started, projectPath: root.value } : null;
}
export function childContext(needs, token, where) {
    const { projectPath, started, kehikko } = where;
    return needs.host({ projectPath, projectId: started.projectId, token, kehikko, messages: false, notices: true }).catch(() => null);
}
export function filedPlace(places, session, started, homeOf, named) {
    const home = places ? homeOf(places, session) : null;
    const entry = places && Object.hasOwn(places.sessions, session) ? places.sessions[session] : undefined;
    return home && places ? named(home, places, started) : entry?.detached || entry?.ignored ? null : started;
}
export function retryFiling(read, session, left, needs, homeOf, again, delay) {
    const entry = read.ok && Object.hasOwn(read.value.sessions, session) ? read.value.sessions[session] : undefined;
    if (left <= 1 || !needs.later || (read.ok && homeOf(read.value, session)) || entry?.ignored || entry?.detached)
        return;
    needs.later(() => void again().catch(() => { }), delay);
}
const ownOfKey = (places, key) => (Object.hasOwn(places.places, key) ? (places.places[key]?.own ?? places.places[key]?.current ?? null) : null);
/** A token already assigned to a conversation is never handed to its replacement. */
export async function fileConversation(input) {
    const { projectPath, place, said, token, read, needs, byToken, placeKey, born, placeless, prefix, command, homeOf, isPlaceless } = input;
    if (!read.ok)
        return false;
    const places = read.value;
    function leftAlone(id) {
        const entry = Object.hasOwn(places.sessions, id) ? places.sessions[id] : undefined;
        return Boolean(homeOf(places, id) || entry?.ignored || entry?.detached || isPlaceless(places, id));
    }
    if (leftAlone(said))
        return false;
    const session = await input.settled();
    if (!session || !input.current())
        return false;
    if (session !== said && leftAlone(session))
        return true;
    const free = !byToken(places, token);
    const before = ownOfKey(places, placeKey(place));
    const written = born(projectPath, place, session, free ? token : null, placeless() ? { placeless: true } : {});
    if (!written.ok) {
        needs.log(`${prefix}: ${session} could not be filed under the place it was started at — ${written.error}`);
        return false;
    }
    needs.log(`${prefix}: ${session} filed under the place it was started at${before ? '' : ', as its kehikko’s own (it had none)'} — no ${command} needed`);
    needs.told(projectPath, { key: placeKey(place), session });
    return true;
}
export function contextRequest(asked, events, needs, pattern, projectRoot) {
    const checked = checkedEvent(asked, events, needs.program, pattern);
    if (!checked)
        return null;
    if (checked.event === 'SubagentStart')
        return { ...checked, child: true };
    const launch = launchOf(checked.token, needs, projectRoot);
    if (launch && checked.event === 'PostToolUse' && needs.between && !needs.between.due(checked.token, launch.projectPath))
        return null;
    return launch && { ...checked, ...launch, child: false };
}
