export class Scenario {
    folders;
    made = [];
    project;
    n = 0;
    constructor(folders) {
        this.folders = folders;
        this.project = this.dir('project');
    }
    dir(what) {
        const { join, tmpdir, mkdtempSync, realpathSync, prefix } = this.folders;
        const one = realpathSync(mkdtempSync(join(tmpdir(), prefix + what + '-')));
        this.made.push(one);
        return one;
    }
    removeFolders(exists = () => true) {
        for (const one of this.made)
            if (exists(one))
                this.folders.rmSync(one, { recursive: true, force: true });
    }
}
