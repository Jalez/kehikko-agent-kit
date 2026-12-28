/** Each scenario owns its temporary project and any other folders it creates. */
export interface Folders {
    prefix: string;
    join(...paths: string[]): string;
    tmpdir(): string;
    mkdtempSync(prefix: string): string;
    realpathSync(path: string): string;
    rmSync(path: string, options: {
        recursive: true;
        force: true;
    }): void;
}
export declare abstract class Scenario {
    private readonly folders;
    protected readonly made: string[];
    readonly project: string;
    protected n: number;
    constructor(folders: Folders);
    protected dir(what: string): string;
    protected removeFolders(exists?: (path: string) => boolean): void;
}
