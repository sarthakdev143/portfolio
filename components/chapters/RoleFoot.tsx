"use client";

import type { ByRole } from "@/lib/roles";
import { useRole } from "@/components/role/RoleProvider";

// The reader's running foot under a chapter (ChapterFooter works out every role's).

export type FootLink = { href: string; label: string; mark: "↓" | "↗"; download?: boolean };
export type Foot = { label: string; note?: string; links: FootLink[] };

export function RoleFoot({ feet }: { feet: ByRole<Foot | null> }) {
    const role = useRole().role ?? "explorer";
    const foot = feet[role];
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
