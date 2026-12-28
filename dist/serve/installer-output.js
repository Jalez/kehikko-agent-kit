export function installerOutput(escapes) {
    function plain(output) {
        return output.replace(escapes, '').replace(/\r/g, '');
    }
    function deniedWrite(output) {
        return /\bEACCES\b|permission denied/i.test(plain(output));
    }
    return { plain, deniedWrite };
}
export function installLine(line, chosen) {
    return line ? { ...chosen, line } : chosen;
}
export function installer(defaults, override, choose, path) {
    return {
        install(env = defaults()) {
            return installLine(env[override], choose(env));
        },
        installEnvironment(env = defaults()) {
            return { ...env, PATH: path(env) };
        },
    };
}
