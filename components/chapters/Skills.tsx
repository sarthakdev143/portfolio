import { SKILLS } from "@/lib/config";
import ChapterTitle from "./ChapterTitle";
import SkillsCase from "./SkillsCase";

// The type case: every tool, sorted into drawers. Recruiters get each drawer as a column
// of chips; everyone else gets them as running text (engineers also see the stack with
// each project, but the full list still prints here so no path loses it). The heading
// is the same for every role; SkillsCase sets the drawers for the reader.

export default function Skills() {
    const total = SKILLS.reduce((n, s) => n + s.items.length, 0);
    return (
        <section id="skills" aria-labelledby="skills-title">
            <div className="wrap py-[clamp(56px,7vw,104px)]">
                <div className="flex flex-col gap-3 border-b-2 border-ink pb-4 sm:flex-row sm:items-end sm:justify-between sm:gap-6">
                    {/* No plates: at this size their fringe smears the accent. */}
                    <ChapterTitle id="skills-title" className="t-title" plates={false}>
                        The type <em className="t-accent">case</em>
                    </ChapterTitle>
                    <p className="t-label shrink-0 pb-1">
                        {total} tools <span className="t-slash" aria-hidden="true">/</span> {SKILLS.length} drawers
                    </p>
                </div>

                <SkillsCase skills={SKILLS.map((s) => ({ category: s.category, items: [...s.items] }))} />
            </div>
        </section>
    );
}
