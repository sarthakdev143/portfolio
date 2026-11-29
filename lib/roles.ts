// Who's visiting, as the visitor log asks it, and which pieces of work have a case
// study of their own.

export type Role = "founder" | "recruiter" | "engineer" | "explorer";

export const ROLES: readonly { id: Role; label: string }[] = [
    { id: "founder", label: "Founder" },
    { id: "recruiter", label: "Recruiter / Hiring" },
    { id: "engineer", label: "Engineer" },
    { id: "explorer", label: "Just exploring" },
];

/** The case studies: 8x (an experience entry), the three flagship projects, and Unkneel. */
export type FlagshipId = "8x" | "downbeat" | "oss-scout" | "doomscroller" | "unkneel";

export const FLAGSHIP_IDS: readonly FlagshipId[] = ["oss-scout", "doomscroller", "unkneel", "downbeat", "8x"];
