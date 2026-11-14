import { CHAPTER_FOOTER } from "./copy";
import { PROJECTS, SITE_CONFIG } from "./config";
import type { ChapterId, Role } from "./roles";

// The running foot under a chapter, by role: recruiters get the resume one tap away in
// every chapter; engineers get the code under every build (flagships and the index).
// Founders and explorers read on without one, so the server HTML (the explorer's) has
// none, and the other roles' feet arrive with lib/roleCopy.

export type FootLink = { href: string; label: string; mark: "↓" | "↗"; download?: boolean };
export type Foot = { label: string; note?: string; links: FootLink[] };

const github: FootLink = { href: SITE_CONFIG.socials.github, label: CHAPTER_FOOTER.code.more, mark: "↗" };

export function footFor(id: ChapterId, role: Role): Foot | null {
    if (role === "recruiter") {
        return {
            label: CHAPTER_FOOTER.resume.label,
            links: [{ href: SITE_CONFIG.resumePath, label: CHAPTER_FOOTER.resume.action, mark: "↓", download: true }],
        };
    }
    if (role !== "engineer" || id === "career" || id === "origins") return null;

    const code = CHAPTER_FOOTER.code;
    const project = PROJECTS.find((p) => p.slug === id);
    if (!project) return { label: code.label, links: [github] }; // 8x (its code is 8x's) and the index
    if (project.link.includes("github.com")) {
        return { label: code.label, links: [{ href: project.link, label: code.source, mark: "↗" }, github] };
    }
    // Downbeat: the repo is private, so the code link is the running app.
    return { label: code.label, note: code.private, links: [{ href: project.link, label: code.live, mark: "↗" }, github] };
}
