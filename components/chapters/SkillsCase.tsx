"use client";

import { skillsModeFor } from "@/lib/roles";
import { useRole } from "@/components/role/RoleProvider";
import DotList from "@/components/print/DotList";

// The type case's drawers, set for the reader: "full" (recruiters) sets each drawer as
// a column of chips; "compact" and "inline" set them as running text.

type Drawer = { category: string; items: string[] };

export default function SkillsCase({ skills }: { skills: Drawer[] }) {
    const mode = skillsModeFor(useRole().role);
    return (
        <div data-skills-mode={mode}>
            {mode === "full" ? (
                <div className="mt-8 grid gap-x-10 gap-y-10 sm:grid-cols-2 lg:grid-cols-4">
                    {skills.map((s) => (
                        <div key={s.category}>
                            <h3 className="t-label t-label-ink">{s.category}</h3>
                            <ul className="mt-3 flex flex-wrap gap-1.5">
                                {s.items.map((it) => (
                                    <li key={it} className="chip">
                                        {it}
                                    </li>
                                ))}
                            </ul>
                        </div>
                    ))}
                </div>
            ) : (
                <dl>
                    {skills.map((s) => (
                        <div
                            key={s.category}
                            className="grid grid-cols-1 gap-x-10 gap-y-1 border-b border-ink/25 py-4 md:grid-cols-[13rem_minmax(0,1fr)]"
                        >
                            <dt className="t-label t-label-ink pt-[3px]">{s.category}</dt>
                            <dd className="text-[16px] leading-relaxed text-ink-soft">
                                <DotList items={s.items} />
                            </dd>
                        </div>
                    ))}
                </dl>
            )}
        </div>
    );
}
