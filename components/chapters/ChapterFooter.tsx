import { CHAPTER_FOOTER } from "@/lib/copy";
import { PROJECTS, SITE_CONFIG } from "@/lib/config";
import { byRole, type ChapterId, type Role } from "@/lib/roles";
import { RoleFoot, type Foot, type FootLink } from "./RoleFoot";

// The running foot under a chapter, by role: recruiters get the resume one tap away in
// every chapter; engineers get the code under every build (flagships and the index).
// Founders and explorers read on without one. Worked out here, on the server, for every
// role; RoleFoot prints the reader's.

const github: FootLink = { href: SITE_CONFIG.socials.github, label: CHAPTER_FOOTER.code.more, mark: "↗" };

function footFor(id: ChapterId, role: Role): Foot | null {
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

export default function ChapterFooter({ id }: { id: ChapterId }) {
    return <RoleFoot feet={byRole((r) => footFor(id, r))} />;
}
