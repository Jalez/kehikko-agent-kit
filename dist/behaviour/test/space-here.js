import { withSkillTestFolder } from '../../record/skill-files.js';
import { skillPath, skillTextIssue } from 'kehikot-module-protocol';
import { LEGACY_SPACE_HERE, SPACE_HERE } from '../../page/space-here.js';
const commands = [SPACE_HERE, LEGACY_SPACE_HERE];
/** Check the shared declarations and served text with the provider's invocation and transport. */
export function checkSpaceHereSkills(expect, names, skillAt, prefix, transport) {
    expect(names).toEqual(commands);
    for (const name of commands) {
        const served = skillAt(skillPath(name));
        if (!served)
            throw new Error(`Missing skill ${name}`);
        expect(served.name).toBe(name);
        expect(skillTextIssue(served.text, name)).toBe(null);
        expect(served.text).toContain(`Only a person runs it, by typing ${prefix}${name}`);
        expect(served.text).toContain('disconnect this conversation while keeping its history');
        if (name === SPACE_HERE)
            expect(served.text).not.toContain(prefix + LEGACY_SPACE_HERE);
        expect(served.text).toContain(transport);
    }
}
/** Check the installed commands' invocation policy and release the isolated session kit. */
export async function checkSpaceHereInstallation(expect, root, open, close) {
    await withSkillTestFolder(root, async (base) => {
        const kit = await open(base);
        try {
            expect(kit.skills.map(({ name, implicit }) => [name, implicit])).toEqual(commands.map(name => [name, false]));
        }
        finally {
            close(kit, base);
        }
    });
}
