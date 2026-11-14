import { PROJECTS } from "@/lib/config";
import ChapterLabel from "@/components/chapters/ChapterLabel";
import ChapterFooter from "@/components/chapters/ChapterFooter";
import ChapterTitle from "@/components/chapters/ChapterTitle";
import { framingFor } from "@/components/chapters/framingFor";
import { ChapterNo, RoleHeadline, RoleKicker, RoleProof, RoleText } from "@/components/chapters/RoleCopy";
import RegistrationMark from "@/components/print/RegistrationMark";
import IndexList from "./IndexList";

// Everything that isn't a flagship, one full-width row each, set like a printer's
// index: column heads, ruled rows, and each project's schematic a hover (or a tap)
// away.

const projects = PROJECTS.filter((p) => p.tier === "index");

export default function WorkIndex() {
    const copy = framingFor("index");
    return (
        <div className="wrap py-[clamp(72px,10vw,150px)]">
            <ChapterLabel no={<ChapterNo id="index" />} name="Index" meta={`${projects.length} more builds`} />

            <div className="mt-10 grid gap-8 lg:mt-14 lg:grid-cols-12 lg:gap-x-12">
                <div className="lg:col-span-7">
                    <RoleKicker id="index" explorer={copy.kicker} />
                    <ChapterTitle id="index-title" className="t-chapter mt-4">
                        <RoleHeadline id="index" explorer={copy.headline} />
                    </ChapterTitle>
                </div>
                <div className="lg:col-span-4 lg:col-start-9 lg:self-end">
                    <p className="t-lede">
                        <RoleText id="index" explorer={copy.hook} />
                    </p>
                    <RoleProof id="index" explorer={copy.proof} className="mt-6" />
                </div>
            </div>

            {/* Column heads, as a printed index sets them. The rows say it all again. */}
            <div aria-hidden="true" className="mt-20 hidden grid-cols-12 gap-x-8 pb-3.5 lg:grid">
                <span className="t-label pl-1">No.</span>
                <span className="t-label col-span-5">Project</span>
                <span className="t-label col-span-4 col-start-7">What it is · stack</span>
                <span className="t-label col-span-2 col-start-11 text-right">Code</span>
            </div>

            <div className="mt-14 lg:mt-0">
                <IndexList projects={projects} />
            </div>

            <p className="mt-6 flex items-center gap-2.5 t-label">
                <RegistrationMark size={14} className="shrink-0 text-ink/55" />
                <span className="tap:hidden">Hover or tab to a row to see how it&rsquo;s built</span>
                <span className="preview:hidden">Tap a row to see how it&rsquo;s built</span>
            </p>

            <ChapterFooter id="index" />
        </div>
    );
}
