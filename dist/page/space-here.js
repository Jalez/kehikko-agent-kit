export const SPACE_HERE = 'space-here';
export const LEGACY_SPACE_HERE = 'kehikot-here';
/** What the person types or copies in this program. */
export function spaceHereCommand(prefix) {
    return `${prefix}${SPACE_HERE}`;
}
/** Empty-state text for both the module's own footer and the host-drawn footer. */
export function spaceHereEmpty(program, prefix) {
    return `No conversation is connected to this space. Type ${spaceHereCommand(prefix)} in the ${program} conversation you want here.`;
}
