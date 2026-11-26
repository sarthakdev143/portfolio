// Who's visiting, as the visitor log asks it, and which pieces of work have a case
// study of their own.

export type Role = "founder" | "recruiter" | "engineer" | "explorer";

export const ROLES: readonly { id: Role; label: string }[] = [
    { id: "founder", label: "Founder" },
    { id: "recruiter", label: "Recruiter / Hiring" },
    { id: "engineer", label: "Engineer" },
    { id: "explorer", label: "Just exploring" },
];

/** The four case studies: 8x (an experience entry) and the three flagship projects. */
export type FlagshipId = "8x" | "downbeat" | "oss-scout" | "doomscroller";

export const FLAGSHIP_IDS: readonly FlagshipId[] = ["8x", "downbeat", "oss-scout", "doomscroller"];
