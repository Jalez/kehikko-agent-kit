export declare function projectIdAt(projectPath: string): string | null;
export declare function tailOfFile(file: string, most: number): Promise<string>;
export declare function sameProject(run: {
    projectPath: string;
    projectId: string | null;
}, root: string, id?: string | null, idAt?: (path: string) => string | null, there?: (path: string) => boolean): boolean;
