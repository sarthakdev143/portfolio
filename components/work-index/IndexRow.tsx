import { PROJECTS } from "@/lib/config";
import DotList from "@/components/print/DotList";

export type IndexProject = (typeof PROJECTS)[number];

// One line of the index: number, title, one-liner, stack. The title link stretches
// over the whole row, so the row is one focusable, clickable thing. Task 13 adds the
// hover preview and the tap-to-expand schematic.

export default function IndexRow({ project, n }: { project: IndexProject; n: number }) {
    return (
        <li className="group relative grid grid-cols-[2.5rem_minmax(0,1fr)] gap-x-3 gap-y-3 border-b-2 border-ink py-7 transition-colors duration-300 hover:bg-sheet has-[a:focus-visible]:bg-sheet has-[a:focus-visible]:outline-2 has-[a:focus-visible]:outline-offset-[-2px] has-[a:focus-visible]:outline-blue sm:grid-cols-[3.5rem_minmax(0,1fr)] lg:grid-cols-12 lg:gap-x-8 lg:py-9">
            <span className="t-label pt-[0.35em] tabular-nums lg:col-span-1 lg:pl-2">{String(n).padStart(2, "0")}</span>

            <div className="pr-12 lg:col-span-4 lg:pr-0">
                <h3 className="t-title transition-colors duration-300 group-hover:text-blue">
                    <a
                        href={project.link}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="outline-none after:absolute after:inset-0 after:content-['']"
                    >
                        {project.title}
                    </a>
                </h3>
                <p className="t-label mt-3">{project.tagline}</p>
            </div>

            <p className="col-start-2 text-[16px] leading-[1.55] text-ink-soft lg:col-span-4 lg:col-start-auto">
                {project.hook}
            </p>

            <p className="col-start-2 font-mono text-[12px] leading-[1.7] tracking-[0.02em] text-muted lg:col-span-2 lg:col-start-auto">
                <DotList items={project.tech} dotClassName="text-ink/40" />
            </p>

            <span
                aria-hidden="true"
                className="absolute right-0 top-7 grid h-9 w-9 place-items-center rounded-full border-2 border-ink bg-paper text-[16px] transition-[transform,background-color,box-shadow] duration-300 group-hover:-translate-x-0.5 group-hover:-translate-y-0.5 group-hover:bg-orange group-hover:shadow-[3px_3px_0_var(--color-ink)] lg:static lg:col-span-1 lg:mr-2 lg:justify-self-end"
            >
                ↗
            </span>
        </li>
    );
}
