/** Each scenario owns its temporary project and any other folders it creates. */
export interface Folders {
  prefix: string
  join(...paths: string[]): string
  tmpdir(): string
  mkdtempSync(prefix: string): string
  realpathSync(path: string): string
  rmSync(path: string, options: { recursive: true; force: true }): void
}

export abstract class Scenario {
  protected readonly made: string[] = []
  readonly project: string
  protected n = 0

  constructor(private readonly folders: Folders) {
    this.project = this.dir('project')
  }

  protected dir(what: string): string {
    const { join, tmpdir, mkdtempSync, realpathSync, prefix } = this.folders
    const one = realpathSync(mkdtempSync(join(tmpdir(), prefix + what + '-')))
    this.made.push(one)
    return one
  }

  protected removeFolders(exists: (path: string) => boolean = () => true) {
    for (const one of this.made) if (exists(one)) this.folders.rmSync(one, { recursive: true, force: true })
  }
}
