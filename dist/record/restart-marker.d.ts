import { type PlacedGuard } from 'kehikot-module-protocol';
interface MarkerStore {
    read(file: string): string | null;
    write(file: string, boot: string): void;
}
/** One boot per module instance. Each session supplies its own marker path. */
export declare function restartMarker(store?: MarkerStore): {
    BOOT: string;
    restartedSince: (file: string, boot?: string) => boolean;
};
/**
 * Kehikot's stable address for module `id` (`http://127.0.0.1:<host port>/m/<id>`), read from a
 * session's doors: the host writes them there when its stable addresses are on, and that address
 * follows the module to whatever port it bound after a restart. Null when no door is written that
 * way (the addresses are off, or an older host): the hooks then ask the registration and the origin.
 */
export declare function stableAddress(doors: readonly {
    url: string;
}[], id: string): string | null;
/**
 * The guards last handed for a session, kept on disk beside what it was told, so a module that
 * restarted while the host is still away does not take "no answer" for "no guards". Read back as
 * old (`at: 0`): the host is asked first, and these are used only when it does not answer. Never throws.
 */
export declare function writeKeptGuards(file: string, guards: readonly PlacedGuard[]): void;
export declare function readKeptGuards(file: string): {
    at: number;
    guards: PlacedGuard[];
} | null;
export {};
