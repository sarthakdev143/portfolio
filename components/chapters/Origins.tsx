import { ACHIEVEMENTS, EDUCATION } from "@/lib/config";
import { ageOn } from "@/lib/age";
import RegistrationMark from "@/components/print/RegistrationMark";
import ChapterLabel from "./ChapterLabel";
import ChapterFooter from "./ChapterFooter";
import ChapterTitle from "./ChapterTitle";
import { framingFor } from "./framingFor";
import { ChapterNo, RoleHeadline, RoleKicker, RoleProof, RoleText } from "./RoleCopy";

// The one place age appears: once, in body text, never as a headline or a stat.
// It is his age when the RavWolf internship began (October 2025), so it never goes
// stale and the server and client always agree.
const INTERNSHIP_START = new Date(2025, 9, 1);

/** "Title — detail" entries from config, split at the first em dash. The detail stands
 *  on its own line, so it starts with a capital. */
function split(entry: string): { title: string; detail?: string } {
    const at = entry.indexOf(" — ");
    if (at === -1) return { title: entry };
    const detail = entry.slice(at + 3);
    return { title: entry.slice(0, at), detail: detail.charAt(0).toUpperCase() + detail.slice(1) };
}

export default function Origins() {
    const age = ageOn(INTERNSHIP_START);
    const [headBoy, ...prizes] = ACHIEVEMENTS.map(split);
    const [degree, school] = EDUCATION;
    const copy = framingFor("origins");

    return (
        <div className="wrap py-[clamp(72px,10vw,150px)]">
            <ChapterLabel no={<ChapterNo id="origins" />} name="Origins" meta="Indore, India" />

            <div className="mt-10 grid gap-14 lg:mt-14 lg:grid-cols-12 lg:gap-x-12">
                <div className="lg:col-span-7">
                    <RoleKicker id="origins" explorer={copy.kicker} />
                    <ChapterTitle id="origins-title" className="t-chapter mt-4">
                        <RoleHeadline id="origins" explorer={copy.headline} />
                    </ChapterTitle>
                    <p className="t-lede mt-10">
                        <RoleText id="origins" explorer={copy.hook} />
                    </p>
                    {/* The same for every role: the story, and the one place age is said. */}
                    <p className="t-body mt-6 text-ink">
                        While still in school ({age}) and Head Boy, I was also a frontend intern at RavWolf,
                        building React interfaces and wiring Python APIs into an early-stage AI product.
                    </p>
                    <p className="t-body mt-5">
                        Class XII wrapped up in 2026 on the ISC board. Then came a founding-engineer seat at
                        Augment Infotech, seven enterprise accounts across four timezones, and after that, 8x.
                        These days I’m also working toward a B.Tech in IoT &amp; Cybersecurity.
                    </p>
                    <RoleProof id="origins" explorer={copy.proof} className="mt-8" />
                </div>

                <aside aria-label="Education and honours" className="lg:col-span-5 lg:col-start-8 lg:pt-4">
                    <div className="print-card print-card-lift p-6 sm:p-8">
                        <div className="flex items-center justify-between">
                            <p className="t-label t-label-ink">Education &amp; honours</p>
                            <RegistrationMark size={16} className="text-ink/60" />
                        </div>
                        <dl className="mt-6">
                            <Entry term="Leadership" title={headBoy.title} detail={headBoy.detail} />
                            {school && (
                                <Entry
                                    term="Class XII"
                                    title={`${school.institution}`}
                                    detail={`${school.degree.replace("Class XII — ", "")} · ${school.note} · ${school.period}`}
                                />
                            )}
                            {degree && (
                                <Entry
                                    term="Now"
                                    title={degree.degree}
                                    detail={`${degree.institution} · ${degree.period} · ${degree.note}`}
                                />
                            )}
                            <div className="border-t border-ink/25 pt-4">
                                <dt className="t-label">Prizes</dt>
                                {prizes.map((p) => (
                                    <dd key={p.title + p.detail} className="mt-2 text-[15px] leading-snug text-ink-soft">
                                        <span className="font-semibold text-ink">{p.title}</span>
                                        {p.detail && <> — {p.detail}</>}
                                    </dd>
                                ))}
                            </div>
                        </dl>
                    </div>
                </aside>
            </div>

            <ChapterFooter id="origins" />
        </div>
    );
}

function Entry({ term, title, detail }: { term: string; title: string; detail?: string }) {
    return (
        <div className="border-t border-ink/25 py-4">
            <dt className="t-label">{term}</dt>
            <dd className="mt-1.5 text-[17px] font-semibold leading-snug text-ink">{title}</dd>
            {detail && <dd className="mt-1 text-[15px] leading-snug text-ink-soft">{detail}</dd>}
        </div>
    );
}
