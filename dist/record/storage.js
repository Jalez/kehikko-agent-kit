import { AttachmentConflict } from './belong.js';
import { existsSync, mkdirSync, readFileSync, realpathSync, renameSync, statSync, writeFileSync } from 'node:fs';
import { dirname, isAbsolute, join } from 'node:path';
import { kehikotDir, moduleDir, moduleFile, within } from 'kehikot-module-protocol';
import { writtenPlaces } from './places.js';
import { HeldWrites, writeWhenChanged } from './quiet.js';
import { RecordReads } from './reads.js';
import { sweepRuns } from './runs.js';
import { FILE, NO_PROJECT } from './model.js';
/** One module's synchronous record and settings. Only an explicit ENOENT counts
 * as missing for modules using strict reads, including directory checks. */
export function recordStorage({ ID, IGNORE, empty, tidy, DEFAULTS, settingsOf, refusedFolders, strict, }) {
    /**
     * Everything recorded for one project. Empty when nothing has been yet.
     *
     * Read once per event and parsed once per version of the file (`reads`, the agent kit's `record/reads`): a listing
     * asks it for every conversation the project has, and in a project with hundreds of spaces reading the whole file
     * each time held this process's one thread for most of a second. What is answered is shared and frozen: nothing may
     * change it (`change` edits a copy of its own).
     */
    function readPlaces(projectPath) {
        return reads.event(typeof projectPath === 'string' ? projectPath : '', () => {
            const file = fileFor(projectPath, false);
            return file.ok ? load(file.value) : file;
        });
    }
    const SETTINGS = 'settings';
    /** How this module's files in the project are read and written: to a temporary file and renamed, so a crash never leaves half a file. */
    const FILES = {
        read: (file) => (existsSync(file) ? readFileSync(file, 'utf8') : null),
        write: (file, text) => {
            const temporary = `${file}.${process.pid}.tmp`;
            writeFileSync(temporary, text);
            renameSync(temporary, file);
        },
    };
    /** A project's settings for this module, the defaults where the file says nothing (`settingsOf`). */
    function readSettings(projectPath) {
        const file = fileFor(projectPath, false, SETTINGS);
        if (!file.ok || !existsSync(file.value))
            return { ...DEFAULTS, folders: [] };
        try {
            return settingsOf(JSON.parse(readFileSync(file.value, 'utf8')));
        }
        catch {
            return { ...DEFAULTS, folders: [] };
        }
    }
    /** Why each folder on the project's list that is refused is refused (folders.ts): what a session started now is told it was not given. */
    function readRefusedFolders(projectPath) {
        const file = fileFor(projectPath, false, SETTINGS);
        if (!file.ok || !existsSync(file.value))
            return [];
        try {
            const said = JSON.parse(readFileSync(file.value, 'utf8'));
            return refusedFolders(said?.folders);
        }
        catch {
            return [];
        }
    }
    /**
     * Write a project's settings, whole: a key not given is kept as the file says it. A person's press — in the page, or
     * the host's Settings with its pass — is the only caller.
     */
    function writeSettings(projectPath, settings) {
        const file = fileFor(projectPath, true, SETTINGS);
        if (!file.ok)
            return file;
        const whole = settingsOf({ ...readSettings(projectPath), ...settings });
        /* A press that changes nothing writes nothing. */
        writeWhenChanged(FILES, file.value, `${JSON.stringify(whole, null, 2)}\n`);
        return { ok: true, value: whole };
    }
    /** How the record is read and written: as every file here (`FILES`), with the `.gitignore` put beside it first. */
    const RECORD_FILES = {
        read: (file) => {
            if (!strict)
                return FILES.read(file);
            try {
                return readFileSync(file, 'utf8');
            }
            catch (error) {
                if (error.code === 'ENOENT')
                    return null;
                throw error;
            }
        },
        write: (file, text) => {
            unshared(file);
            FILES.write(file, text);
        },
    };
    /**
     * What the record is changed to, written once the event being handled is over, and only when its bytes
     * differ from what the file holds (`kehikot-agent-kit/record/quiet`): a turn that marks a conversation
     * working and says since when it is working is one write, and a change to what the file already says is
     * none. A work machine's antivirus scans every file that changes. Everything read here sees what was
     * changed, held or not; what is held is written before the process exits.
     */
    const held = new HeldWrites(RECORD_FILES, (file, error) => console.error(`%s: %s could not be written: %s`, ID, file, error instanceof Error ? error.message : String(error)));
    process.on('exit', () => held.flush());
    /** What is held written now, rather than once the event is over: for a test that reads the file itself. */
    function flushRecord() {
        held.flush();
    }
    /** The record read once per event and parsed once per version, shared frozen (the agent kit's `record/reads`). */
    const reads = new RecordReads((text) => tidy(JSON.parse(text)));
    /** How many times a record's text has been parsed in this process: what a test holds to the number of versions read. */
    const recordParses = {
        get count() {
            return reads.parses;
        },
    };
    /**
     * Read, change, write — with no `await` anywhere between, on purpose (keep the edit synchronous). What is written is held until the event is over (`held`).
     */
    function change(projectPath, edit, durable = false) {
        const file = fileFor(projectPath, true);
        if (!file.ok)
            return file;
        const read = load(file.value, true);
        if (!read.ok)
            return read;
        /* An edit that answers false found nothing to do, and nothing is written — unless runs that ended done leave
           their places now (the agent kit's `sweepRuns`: a run is never a place's own or last open, and goes once done). */
        let declined;
        try {
            declined = edit(read.value) === false;
        }
        catch (error) {
            if (error instanceof AttachmentConflict)
                return { ok: false, error: error.message };
            throw error;
        }
        const swept = sweepRuns(read.value);
        if (declined && !swept)
            return read;
        const text = `${JSON.stringify(writtenPlaces(read.value), null, 2)}\n`;
        try {
            if (durable) {
                held.flush();
                writeWhenChanged(RECORD_FILES, file.value, text);
            }
            else
                held.write(file.value, text);
        }
        catch {
            reads.changed();
            return { ok: false, error: strict?.save ?? 'Could not save the attachment. Check the project folder and retry.' };
        }
        /* What this event read before the change is not what the record holds now. */
        reads.changed();
        return read;
    }
    /** Put the `.gitignore` beside the record if the folder has none. A courtesy: failing to is not a reason to lose a write. */
    function unshared(file) {
        const ignore = join(dirname(file), '.gitignore');
        try {
            /* `wx`: only ever a new file. One that is there — a link included — is somebody's, and is left. */
            writeFileSync(ignore, IGNORE, { flag: 'wx' });
        }
        catch {
            /* There already, or the folder cannot be written to — in which case the write below says so. */
        }
    }
    /** The record in `file`: shared and frozen, parsed once per version of its text (`reads`); `mine`, a copy of the caller's own to change (`change`). */
    function load(file, mine = false) {
        try {
            const text = held.read(file);
            if (text === null)
                return { ok: true, value: empty() };
            return { ok: true, value: reads.parsed(file, text, mine) };
        }
        catch {
            return { ok: false, error: `${file} is not readable JSON. Nothing was changed; fix or remove the file.` };
        }
    }
    /** The record's path, checked to resolve inside the project. `make` creates the folder first. */
    function fileFor(projectPath, make, name = FILE) {
        const root = projectRoot(projectPath);
        if (!root.ok)
            return root;
        const dir = moduleDir(root.value, ID);
        const levels = [kehikotDir(root.value), dir];
        /* Checked before making anything, so a folder that escapes is never written
           into, and again after, for what mkdir just made. */
        const escaped = escapesAny(root.value, levels);
        if (escaped)
            return { ok: false, error: escaped };
        if (!strict) {
            // A file in either directory position is a storage error even for a
            // reader. Treating the record as empty would allow another launch.
            try {
                if (levels.some((level) => existsSync(level) && !statSync(level).isDirectory())) {
                    return { ok: false, error: 'The project’s agent record folder is blocked by a file.' };
                }
            }
            catch {
                return { ok: false, error: 'Could not check the project’s agent record folder.' };
            }
        }
        if (make) {
            try {
                mkdirSync(dir, { recursive: true });
            }
            catch {
                return { ok: false, error: strict?.create ?? 'Could not save the attachment. Check the project’s .kehikot folder and retry.' };
            }
            const after = escapesAny(root.value, levels);
            if (after)
                return { ok: false, error: after };
        }
        const file = moduleFile(root.value, ID, name);
        if (existsSync(file)) {
            const out = escapes(root.value, file);
            if (out)
                return { ok: false, error: out };
        }
        return { ok: true, value: file };
    }
    /** The project's folder, resolved, or the sentence saying why it is not one. */
    function projectRoot(projectPath) {
        const raw = typeof projectPath === 'string' ? projectPath.trim() : '';
        if (!raw)
            return { ok: false, error: NO_PROJECT };
        if (!isAbsolute(raw))
            return { ok: false, error: `"${raw}" is not an absolute path.` };
        try {
            const real = realpathSync(raw);
            if (!statSync(real).isDirectory())
                return { ok: false, error: `"${raw}" is not a folder.` };
            return { ok: true, value: real };
        }
        catch {
            return { ok: false, error: `there is no folder at "${raw}" on this machine.` };
        }
    }
    function escapesAny(root, paths) {
        for (const path of paths) {
            if (strict) {
                try {
                    if (!statSync(path).isDirectory())
                        return strict.blocked;
                }
                catch (error) {
                    if (error.code === 'ENOENT')
                        continue;
                    return strict.check;
                }
            }
            else if (!existsSync(path))
                continue;
            const escaped = escapes(root, path);
            if (escaped)
                return escaped;
        }
        return null;
    }
    function escapes(root, child) {
        let real;
        try {
            real = realpathSync(child);
        }
        catch {
            return `${child} could not be resolved, so nothing is read or written through it.`;
        }
        return within(root, real) ? null : `${child} resolves to ${real}, outside the project. Refused rather than followed.`;
    }
    return { readPlaces, readSettings, readRefusedFolders, writeSettings, flushRecord, recordParses, change, projectRoot };
}
/** The default project-local ignore file. Keep the module's explanation and line breaks verbatim. */
export function recordIgnore(program, description) {
    return `# Which ${program} session belongs to which place in this project.
#
# Not shared by default. The sessions themselves are on the computer where
# they ran ${description}
#
# To share it anyway, delete the two lines below and keep this file: it is
# only written when there is none.
${FILE}.json
${FILE}.json.*.tmp
`;
}
/** Fail closed when the attachment record cannot be read or saved. */
export function strictRecord(program) {
    return {
        blocked: `The ${program} record path is blocked by a file.`,
        check: `Could not read the ${program} record folder.`,
        create: `Could not create the ${program} record folder.`,
        save: `Could not save the ${program} attachment. Check the project folder and try again.`,
    };
}
