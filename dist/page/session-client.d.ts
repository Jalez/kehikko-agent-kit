import type { RowProof } from './conversation-actions.js';
import type { Told } from './told.js';
export interface SessionClient<Listing, ActivityRow, Metered, Notice, SessionsChanged, Stated> {
    place(projectPath: string, key: string, projectId?: string | null): Promise<Listing>;
    rekey(projectPath: string, kehikko: {
        key: string;
        name: string;
        id?: number;
    }): Promise<void>;
    end(session: string): Promise<void>;
    restart?(session: string, why?: 'moved' | 'doors' | 'folders'): Promise<void>;
    assign?(projectPath: string, key: string, session: string, own: boolean, kehikkoName?: string, replace?: readonly string[]): Promise<void>;
    doors?(session: string): Promise<{
        added: string[];
        removed: string[];
        moved?: string[];
    } | null>;
    showing?(page: string, at: {
        projectPath: string;
        key: string;
        kehikkoName: string;
        partNames: string[];
        onScreen: boolean;
    } | null): Promise<void>;
    rename(projectPath: string, key: string, session: string, label: string, proof: RowProof): Promise<void>;
    detach(projectPath: string, key: string, session: string, proof?: RowProof): Promise<void>;
    deleteOther(projectPath: string, key: string, session: string, confirm: boolean, reviewed?: string): Promise<{
        outcome: 'ask';
        reviewed?: string;
        lost: string;
    } | {
        outcome: 'deleted';
        said: string;
    } | {
        outcome: 'refused';
        why: string;
    }>;
    told?(projectPath: string, session: string): Promise<Told | null>;
    feed?(notices: boolean, heard: {
        state(stated: Stated): void;
        notice(notice: Notice): void;
        activity?(items: ActivityRow[]): void;
        sessions?(event?: SessionsChanged): void;
        context?(said: Metered): void;
        attached?(): void;
    }, project?: string | null, page?: string): () => void;
}
/** Ticketed session routes and the reconnecting feed. Modules supply their own settings and task routes. */
export declare function sessionClient<Listing, ActivityRow, Metered, Notice, SessionsChanged, Stated>(): SessionClient<Listing, ActivityRow, Metered, Notice, SessionsChanged, Stated>;
export interface ResumeSettings {
    settings?(projectPath: string): Promise<{
        resumeCutOff: boolean;
    }>;
    setResume?(projectPath: string, resumeCutOff: boolean): Promise<{
        resumeCutOff: boolean;
    }>;
}
export declare const resumeSettings: ResumeSettings;
