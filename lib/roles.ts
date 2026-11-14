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
