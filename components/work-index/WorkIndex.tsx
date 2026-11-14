import { PROJECTS } from "@/lib/config";
import ChapterLabel from "@/components/chapters/ChapterLabel";
import IndexRow from "./IndexRow";

// Everything that isn't a flagship, one full-width row each.

export default function WorkIndex({ no }: { no: string }) {
    const projects = PROJECTS.filter((p) => p.tier === "index");
    return (
        <div className="wrap py-[clamp(72px,10vw,150px)]">
            <ChapterLabel no={no} name="Index" meta={`${projects.length} more builds`} />

            <div className="mt-10 grid gap-8 lg:mt-14 lg:grid-cols-12 lg:gap-x-12">
                <h2 id="index-title" className="t-chapter lg:col-span-7">
                    Everything <em className="t-accent">else.</em>
                </h2>
                <p className="t-lede lg:col-span-4 lg:col-start-9 lg:self-end">
                    Seven more builds, from a language model written from scratch to a newsroom run by AI agents.
                </p>
            </div>

            <ol className="mt-14 border-t-2 border-ink lg:mt-20">
                {projects.map((p, i) => (
                    <IndexRow key={p.slug} project={p} n={i + 1} />
                ))}
            </ol>
        </div>
    );
}
