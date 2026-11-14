import { CHAPTER_FOOTER } from "@/lib/copy";
import { PROJECTS, SITE_CONFIG } from "@/lib/config";
import type { ChapterId, Role } from "@/lib/roles";

// The running foot under a chapter, by role: recruiters get the resume one tap away in
// every chapter; engineers get the code under every build (flagships and the index).
// Founders and explorers read on without one.

type FootLink = { href: string; label: string; mark: "↓" | "↗"; download?: boolean };
type Foot = { label: string; note?: string; links: FootLink[] };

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

export default function ChapterFooter({ id, role }: { id: ChapterId; role: Role }) {
    const foot = footFor(id, role);
    if (!foot) return null;
    return (
        // A running foot, set like the chapter's running head (ChapterLabel).
        <footer data-chapter-foot={role} className="mt-12 flex flex-wrap items-center gap-x-4 gap-y-3 lg:mt-16">
            <p className="t-label t-label-ink shrink-0">
                {foot.label}
                {foot.note && (
                    <>
                        <span className="t-slash" aria-hidden="true">/</span>
                        <span className="text-muted">{foot.note}</span>
                    </>
                )}
            </p>
            <span aria-hidden="true" className="h-px min-w-6 flex-1 bg-ink/30" />
            <ul className="flex flex-wrap items-center gap-x-6 gap-y-2">
                {foot.links.map((l) => (
                    <li key={l.href}>
                        <a
                            href={l.href}
                            {...(l.download ? { download: true } : { target: "_blank", rel: "noopener noreferrer" })}
                            className="link-rule text-[16px] font-semibold"
                        >
                            {l.label}
                        </a>
                        <span aria-hidden="true" className="ml-2 font-mono text-[14px] text-orange">
                            {l.mark}
                        </span>
                    </li>
                ))}
            </ul>
        </footer>
    );
}
