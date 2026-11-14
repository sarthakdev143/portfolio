import { SKILLS } from "@/lib/config";
import DotList from "@/components/print/DotList";

// The type case: every tool, sorted into drawers. "full" (recruiters) sets each drawer
// as a column of chips; "compact" sets them as running text. "inline" means the stack
// also travels with each project; the full list still prints here so no path loses it.

export default function Skills({ mode }: { mode: "compact" | "full" | "inline" }) {
    const total = SKILLS.reduce((n, s) => n + s.items.length, 0);
    return (
        <section id="skills" aria-labelledby="skills-title" data-skills-mode={mode}>
            <div className="wrap py-[clamp(56px,7vw,104px)]">
                <div className="flex flex-col gap-3 border-b-2 border-ink pb-4 sm:flex-row sm:items-end sm:justify-between sm:gap-6">
                    <h2 id="skills-title" className="t-title">
                        The type <em className="t-accent">case</em>
                    </h2>
                    <p className="t-label shrink-0 pb-1">
                        {total} tools <span className="t-slash" aria-hidden="true">/</span> {SKILLS.length} drawers
                    </p>
                </div>

                {mode === "full" ? (
                    <div className="mt-8 grid gap-x-10 gap-y-10 sm:grid-cols-2 lg:grid-cols-4">
                        {SKILLS.map((s) => (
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
                        {SKILLS.map((s) => (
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
        </section>
    );
}
