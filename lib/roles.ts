export type Role = "founder" | "recruiter" | "engineer" | "explorer";

export const ROLES: readonly { id: Role; label: string }[] = [
    { id: "founder", label: "Founder" },
    { id: "recruiter", label: "Recruiter / Hiring" },
    { id: "engineer", label: "Engineer" },
    { id: "explorer", label: "Just exploring" },
];

export type ChapterId = "8x" | "downbeat" | "oss-scout" | "doomscroller" | "career" | "origins" | "index";

export const CHAPTER_ORDER: Record<Role, ChapterId[]> = {
    founder: ["8x", "downbeat", "doomscroller", "oss-scout", "career", "origins", "index"],
    recruiter: ["career", "8x", "downbeat", "oss-scout", "doomscroller", "origins", "index"],
    engineer: ["downbeat", "8x", "oss-scout", "doomscroller", "index", "career", "origins"],
    explorer: ["origins", "downbeat", "8x", "oss-scout", "doomscroller", "career", "index"],
};

export function chaptersFor(role: Role | null): ChapterId[] {
    return CHAPTER_ORDER[role ?? "explorer"];
}

export function skillsModeFor(role: Role | null): "compact" | "full" | "inline" {
    if (role === "recruiter") return "full";
    if (role === "engineer") return "inline";
    return "compact";
}

/** The chapters that are flagships: a printed scene each, set as a two-page spread. */
export type FlagshipId = Extract<ChapterId, "8x" | "downbeat" | "oss-scout" | "doomscroller">;

export const FLAGSHIP_IDS: readonly FlagshipId[] = ["8x", "downbeat", "oss-scout", "doomscroller"];

export function isFlagship(id: ChapterId): id is FlagshipId {
    return (FLAGSHIP_IDS as readonly ChapterId[]).includes(id);
}

/** A chapter's two-digit place in this role's path ("01" first). */
export function chapterNo(role: Role | null, id: ChapterId): string {
    return String(chaptersFor(role).indexOf(id) + 1).padStart(2, "0");
}

/** Whether a flagship is set mirrored on this role's path: consecutive flagships
 *  alternate sides, whatever sits between them. */
export function isFlipped(role: Role | null, id: ChapterId): boolean {
    return chaptersFor(role).filter(isFlagship).indexOf(id as FlagshipId) % 2 === 1;
}

/** One value per role: the server hands a role's island every role's version, and the
 *  island prints the reader's (the explorer's until they pick). */
export type ByRole<T> = Record<Role, T>;

export function byRole<T>(of: (role: Role) => T): ByRole<T> {
    return { founder: of("founder"), recruiter: of("recruiter"), engineer: of("engineer"), explorer: of("explorer") };
}
