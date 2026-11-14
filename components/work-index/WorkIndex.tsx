import { PROJECTS } from "@/lib/config";
import { CHAPTER_COPY } from "@/lib/copy";
import type { Role } from "@/lib/roles";
import ChapterLabel from "@/components/chapters/ChapterLabel";
import ChapterFooter from "@/components/chapters/ChapterFooter";
import { Headline, Kicker, ProofList } from "@/components/chapters/Framing";
import IndexRow from "./IndexRow";

// Everything that isn't a flagship, one full-width row each.

export default function WorkIndex({ no, role }: { no: string; role: Role }) {
    const projects = PROJECTS.filter((p) => p.tier === "index");
    const copy = CHAPTER_COPY.index[role];
    return (
        <div className="wrap py-[clamp(72px,10vw,150px)]">
            <ChapterLabel no={no} name="Index" meta={`${projects.length} more builds`} />

            <div className="mt-10 grid gap-8 lg:mt-14 lg:grid-cols-12 lg:gap-x-12">
                <div className="lg:col-span-7">
                    <Kicker text={copy.kicker} />
                    <h2 id="index-title" className="t-chapter mt-4">
                        <Headline text={copy.headline} />
                    </h2>
                </div>
                <div className="lg:col-span-4 lg:col-start-9 lg:self-end">
                    <p className="t-lede">{copy.hook}</p>
                    <ProofList items={copy.proof} className="mt-6" />
                </div>
            </div>

            <ol className="mt-14 border-t-2 border-ink lg:mt-20">
                {projects.map((p, i) => (
                    <IndexRow key={p.slug} project={p} n={i + 1} />
                ))}
            </ol>

            <ChapterFooter id="index" role={role} />
        </div>
    );
}
