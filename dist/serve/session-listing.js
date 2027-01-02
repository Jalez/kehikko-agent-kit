import { attachedIds } from '../record/belong.js';
import { isCleared, isDetached, listedAt } from '../record/sessions.js';
import { elsewhereOf } from '../run/project.js';
import { hasDecisionAt } from '../record/attachment.js';
import { isRun } from '../record/runs.js';
/**
 * The run that is running conversation `id` now: the one whose process is on it. A run is on the
 * conversation it last settled on — after `/clear` or `/resume` in it, the new one — so the
 * conversation it was opened under, and has left, is not running in it any more.
 */
export function runOf(live, id) {
    return live.find((one) => (one.settled ?? one.id) === id);
}
/** A state in words an agent reads without the key to `needs-you`. */
export const DOING = { working: 'working on a turn', 'needs-you': 'waiting for its person', finished: 'its turn is over; at its prompt' };
/** Bind the page and the read-only agent view to the same project and session registry. */
export function sessionListing(liveModule, provider, record, keys, FOLDERED, placeSpace, meter, policy) {
    const { theRuns, sameProject } = liveModule;
    const { headOf, home } = provider;
    const { follow, homeOf, ownOf, projectRoot, readPlaces, recordedIds, sessionsAt } = record;
    const { readPlaceKey, spaceKeyOf } = keys;
    const { contextWords, costSaid, percentOf } = meter;
    const keyNow = policy.keyNow ?? ((run) => run.key);
    function contextSaid(context) {
        return {
            said: `${contextWords(context).line}${context.soon ? ' — compacts soon' : ''}`,
            tokens: context.tokens,
            window: context.window,
            [policy.windowField]: context.windowSure,
            percent: context.percent,
            compactsAtAbout: context.compactAt,
            compactsAtPercent: percentOf(context.compactAt, context.window),
            compactsSoon: context.soon,
            ...(context.afterCompact ? { afterCompact: true } : {}),
            model: context.model,
            ...(context.cost ? { cost: { usd: Number(context.cost.usd.toFixed(4)), said: costSaid(context.cost.usd), live: context.cost.live } } : {}),
            ...(context.compacted ? { compacted: { times: context.compacted.times, last: { ...context.compacted.last, at: context.compacted.last.at === null ? null : new Date(context.compacted.last.at).toISOString() } } } : {}),
            ...(context.split ? { lastRequest: context.split } : {}),
            at: context.at === null ? null : new Date(context.at).toISOString(),
        };
    }
    /** A running session's state, as the fields a row carries: nothing when nothing is known. */
    const stated = (run) => (run?.state ? { state: run.state, since: run.stateSince } : {});
    /**
     * Where a session is running besides here, as a row says it.
     *
     * For one this module runs, what the run itself knows: the background
     * session it is a view of, or the process it was opened as a copy beside.
     * For one it does not, what the program said just now.
     */
    function besides(id, run, running, runs) {
        if (run) {
            if (run.joined)
                return { elsewhere: elsewhereOf(run.joined), as: 'background' };
            if (run.copyOf)
                return { elsewhere: elsewhereOf(run.copyOf), as: 'copy' };
            return {};
        }
        const { background, open } = runs.others(running, id);
        const there = background ?? open;
        return there ? { elsewhere: elsewhereOf(there) } : {};
    }
    /** A recorded place in a few words: its space ("space Auth › Login"), and what its kehikko is called. */
    function placeSaid(entry) {
        return [placeSpace(entry), entry.kehikko?.name || ''].filter(Boolean).join(' · ');
    }
    /**
     * The project's sessions that are not this place's, most likely wanted first:
     * the ones another place of the SAME TOP-LEVEL SPACE holds — other sub-spaces, another
     * kehikko — and then the rest, each group by when it was last active (which
     * is the order `held` arrives in).
     *
     * A place with no space has no "same space": nothing is near it.
     */
    function ordered(held, here, key, places) {
        const epic = readPlaceKey(key)?.epic ?? null;
        const shown = new Set(here);
        /* The places that list each conversation come from the record's index (`listedAt`), never a scan of every place for every conversation. */
        const all = held
            .filter((one) => !shown.has(one.id))
            .map((one) => ({
            one,
            near: epic === null ? [] : listedAt(places, one.id).flatMap((other) => (other !== key && places.places[other].epic === epic ? [placeSaid(places.places[other])] : [])),
        }));
        return [...all.filter((each) => each.near.length), ...all.filter((each) => !each.near.length)];
    }
    /**
     * What the page draws a place from.
     *
     * A place's sessions are the ones the record lists for it, plus any that is
     * running for it and does not exist yet — a new session nobody has spoken to
     * is in memory only (see `record.ts`), and a page that reloads has to find it
     * rather than start a second one beside it.
     */
    async function listingData(projectPath, key, runs, program, projectId) {
        const root = policy.resolveRoot ? await policy.resolveRoot(projectPath) : projectRoot(projectPath);
        if (!root.ok)
            return root;
        /* A key an older page spelled (epic, parts and kehikko) is its space's: asked for under the one spelling. */
        const filed = spaceKeyOf(key);
        if (!filed)
            return { ok: false, error: 'That is not a place.' };
        key = filed;
        if (policy.prime)
            await policy.prime(root.value);
        const recorded = readPlaces(root.value);
        if (!recorded.ok)
            return recorded;
        /* The page framed in this project: the background sessions of all its places are listed from now on, viewed or not. */
        runs.know(root.value);
        const found = await program.find();
        const able = found.file ? await program.supports(found.file) : { ok: true, missing: null, tells: false, lists: false };
        const sessions = runs.sessions();
        const live = policy.visible ? sessions.filter(policy.visible) : sessions;
        /* A session started before this project's folder was renamed is still this project's: it is
           followed to the new folder (`claim`), never matched by the path string alone. */
        for (const run of live)
            runs.claim(run, root.value, projectId);
        const ours = (run) => sameProject(run, root.value, projectId);
        /* A running session that had not been recorded, or named, the last time the
           program spoke may have been since: somebody is about to read the list. */
        await Promise.all(live.filter((run) => !run.settled || !run.label).map((run) => runs.settle(run).catch(() => { })));
        /* With the ids the record names, which may be under the folder's old name (a renamed project). */
        const all = await program.sessions(root.value, recordedIds(recorded.value));
        if (policy.learn)
            for (const one of all)
                policy.learn(runs, one);
        const known = new Map(all.map((one) => [one.id, one]));
        /* Asked now, for this list, and kept nowhere: what is running elsewhere a
           moment from now is asked again when a session is opened (live.ts). */
        const running = found.file && able.ok ? await runs.running(found.file) : { known: false, why: 'failed' };
        /* A conversation the program carried on under a new id is listed under the new one: the old id
           is a step behind it, and opening it would start another copy of an old point in it. The
           record is brought along, so that the next open — here or anywhere — goes straight there. */
        const holding = new Set([...(running.known ? running.active.map((one) => one.session) : []), ...runs.sessions().flatMap((run) => (run.settled ? [run.settled] : []))]);
        let read = recorded;
        for (const id of sessionsAt(recorded.value, key)) {
            // The Inbox still addresses this decision by its original session id.
            if (hasDecisionAt(read.value, key, id))
                continue;
            const head = headOf(id, known, holding);
            if (head === id)
                continue;
            const moved = follow(root.value, id, head, { label: policy.followLabel ? policy.followLabel(known.get(head), recorded.value.sessions[id]) : known.get(head)?.label, lastActive: known.get(head)?.lastActive });
            if (!moved.ok)
                continue;
            const again = readPlaces(root.value);
            if (!again.ok)
                return again;
            read = again;
        }
        /* What has been carried on elsewhere is not offered beside where it went. */
        const held = all.filter((one) => !(one.next ?? []).some((next) => known.has(next)));
        /* A session running in this folder that nothing here started and no place holds is a fact
           about this project too: listed as not yet assigned, never guessed into a place. */
        if (running.known) {
            for (const one of running.active) {
                if (one.cwd !== root.value || live.some((run) => run.id === one.session || run.settled === one.session))
                    continue;
                if (!homeOf(read.value, one.session))
                    runs.sighted(root.value, one.session, 'agents', one.name);
            }
            const again = readPlaces(root.value);
            if (again.ok)
                read = again;
        }
        return { ok: true, root, key, read, found, able, live, ours, running, held, known, runs, program };
    }
    function listingRow({ live, read, known, runs, running }) {
        return (id) => {
            const run = runOf(live, id);
            const kept = Object.hasOwn(read.value.sessions, id) ? read.value.sessions[id] : undefined;
            const keptAt = kept?.lastActive ? Date.parse(kept.lastActive) : NaN;
            const said = known.get(id);
            const label = kept?.customName || policy.title(runs, id, said, kept) || run?.label || kept?.label || '';
            return {
                id,
                label,
                ...(kept?.customName ? { customName: kept.customName } : {}),
                ...(said?.firstPrompt && said.firstPrompt !== label ? { firstPrompt: said.firstPrompt } : {}),
                ...(said?.lastPrompt && said.lastPrompt !== label ? { lastPrompt: said.lastPrompt } : {}),
                ...(said?.prs?.length ? { prs: said.prs } : {}),
                lastActive: known.get(id)?.lastActive ?? (Number.isFinite(keptAt) ? keptAt : (run?.startedAt ?? null)),
                running: Boolean(run),
                ...stated(run),
                /* Neither the program's nor running: all there is of it here is the row in the record. */
                ...(known.has(id) || run ? {} : { missing: true }),
                /* A run Kehikot started for the space: never what the place opens, and gone from it once done (the agent kit's `record/runs`). */
                ...(kept?.task && !kept.kept ? { task: true } : {}),
                ...besides(id, run, running, runs),
            };
        };
    }
    /** The project's permanent id (`context.projectId`), when the page has one: what a run is matched by. */
    async function listing(projectPath, key, runs = theRuns(), program = FOLDERED, projectId = null) {
        const data = await listingData(projectPath, key, runs, program, projectId);
        if (!data.ok)
            return data;
        return renderListing(data);
    }
    async function renderListing(data) {
        const { root, key, read, found, able, live, ours, running, held, runs, program } = data;
        const row = listingRow(data);
        const here = sessionsAt(read.value, key);
        for (const run of live) {
            const id = run.settled ?? run.id;
            /* One a person disconnected is not put back by its run still going. */
            if (ours(run) && keyNow(run) === key && !here.includes(id) && !isDetached(read.value, id) && !isCleared(read.value, id))
                here.push(id);
        }
        const included = new Set(here);
        for (const id of Object.keys(read.value.sessions)) {
            if (!included.has(id) && hasDecisionAt(read.value, key, id))
                here.push(id);
        }
        const attached = attachedIds(read.value, key);
        const install = program.install();
        return {
            ok: true,
            program: {
                name: program.name,
                found: found.file,
                foundAt: found.file ? tidy(found.file) : null,
                looked: found.looked,
                where: lookedIn(found.usual),
                lacks: able.ok ? null : able.missing,
                install: { line: install.line, lands: install.lands },
                asked: running.known ? 'yes' : running.why,
            },
            sessions: await Promise.all(here.map(async (id) => {
                const one = row(id);
                const entry = read.value.sessions[id];
                if (hasDecisionAt(read.value, key, id))
                    one.attention = true;
                if (policy.origin && Object.hasOwn(read.value.sessions, id) && entry)
                    one.origin = policy.origin(entry);
                const context = one.missing ? null : await runs.contextOf(root.value, id).catch(() => null);
                return context ? { ...one, context } : one;
            })),
            current: (() => {
                const entry = Object.hasOwn(read.value.places, key) ? read.value.places[key] : undefined;
                return entry?.current && here.includes(entry.current) ? entry.current : null;
            })(),
            attached,
            own: (() => {
                // During a conflict the recorded owner is only a clue for the chooser.
                // Routing still requires ownOf, and restore considers all attachments.
                if (attached.length > 1) {
                    const saved = read.value.places[key]?.own;
                    return saved && attached.includes(saved) ? saved : null;
                }
                const own = ownOf(read.value, key);
                return own && here.includes(own) && !isRun(read.value, own) ? own : null;
            })(),
            homes: Object.fromEntries(here.flatMap((id) => {
                const home = homeOf(read.value, id);
                return home && home !== key && Object.hasOwn(read.value.places, home) ? [[id, placeSaid(read.value.places[home])]] : [];
            })),
            hook: policy.hook ? await policy.hook() : false,
            others: ordered(held, here, key, read.value).map(({ one, near }) => ({
                ...row(one.id),
                ...(near.length ? { near } : {}),
                ...(!homeOf(read.value, one.id) && !(Object.hasOwn(read.value.sessions, one.id) && read.value.sessions[one.id].ignored) ? { unplaced: true } : {}),
            })),
            running: live.map((run) => ({
                id: run.settled ?? run.id,
                label: run.label,
                projectPath: run.projectPath,
                place: keyNow(run),
                here: ours(run) && keyNow(run) === key && !isDetached(read.value, run.settled ?? run.id),
                startedAt: run.startedAt,
                ...stated(run),
            })),
        };
    }
    /** Where the program was looked for, in few enough words for one sentence. The whole list is `looked`. */
    function lookedIn(usual, at = home()) {
        return ['PATH', ...usual.slice(0, 3).map((dir) => tidy(dir, at))].join(', ');
    }
    /** A path with the home folder written as `~`, as a person would say it. */
    function tidy(path, at = home()) {
        return at && path.startsWith(`${at}/`) ? `~${path.slice(at.length)}` : path;
    }
    async function sessionSnapshot(project, epic) {
        const root = projectRoot(project);
        if (!root.ok)
            throw new Error(root.error);
        const read = readPlaces(root.value);
        if (!read.ok)
            throw new Error(read.error);
        const recorded = await FOLDERED.sessions(root.value, recordedIds(read.value));
        const held = new Map(recorded.map((one) => [one.id, one]));
        const runs = theRuns();
        const live = runs.sessions();
        const running = await runs.running();
        /* Each listed session's context, read from its transcript (only what was appended since the last look). */
        const ids = [...new Set([...recordedIds(read.value), ...recorded.map((one) => one.id), ...live.map((run) => run.settled ?? run.id)])].slice(0, 300);
        const contexts = new Map(await Promise.all(ids.map(async (id) => [id, await runs.contextOf(root.value, id).catch(() => null)])));
        return { root, read, epic, recorded, held, runs, live, running, contexts };
    }
    return { FOLDERED, contextSaid, besides, ordered, listing, lookedIn, keyNow, sessionSnapshot, sameProject, keys, sessionsAt };
}
