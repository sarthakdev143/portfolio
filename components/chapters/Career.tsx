import { EXPERIENCE_DATA } from "@/lib/config";
import ChapterLabel from "./ChapterLabel";
import ChapterFooter from "./ChapterFooter";
import ChapterTitle from "./ChapterTitle";
import { framingFor } from "./framingFor";
import { ChapterNo, RoleHeadline, RoleKicker, RoleProof, RoleText } from "./RoleCopy";

// Roles, companies, dates and one line each. The 8x numbers live only in the 8x
// chapter, so this stays a record rather than a second pitch.

export default function Career() {
    const copy = framingFor("career");
    return (
        <div className="wrap py-[clamp(72px,10vw,150px)]">
            <ChapterLabel no={<ChapterNo id="career" />} name="Career" meta={`${EXPERIENCE_DATA.length} roles · newest first`} />

            <div className="mt-10 grid gap-8 lg:mt-14 lg:grid-cols-12 lg:gap-x-12">
                <div className="lg:col-span-7">
                    <RoleKicker id="career" explorer={copy.kicker} />
                    <ChapterTitle id="career-title" className="t-chapter mt-4">
                        <RoleHeadline id="career" explorer={copy.headline} />
                    </ChapterTitle>
                </div>
                <div className="lg:col-span-4 lg:col-start-9 lg:self-end">
                    <p className="t-lede">
                        <RoleText id="career" explorer={copy.hook} />
                    </p>
                    <RoleProof id="career" explorer={copy.proof} className="mt-6" />
                </div>
            </div>

            <ol className="mt-14 border-t-2 border-ink lg:mt-20">
                {EXPERIENCE_DATA.map((job) => (
                    <li
                        key={job.company}
                        className="grid gap-x-12 gap-y-4 border-b-2 border-ink py-8 lg:grid-cols-12 lg:py-10"
                    >
                        <p className="t-label t-label-ink lg:col-span-3 lg:pt-2">{job.period}</p>

                        <div className="lg:col-span-4">
                            <h3 className="t-title normal-case">{job.company}</h3>
                            <p className="mt-3 font-mono text-[13px] font-semibold uppercase tracking-[0.06em] text-ink">
                                {job.role}
                            </p>
                            <p className="t-label mt-1">{job.location}</p>
                        </div>

                        <div className="lg:col-span-5">
                            <p className="t-body">{job.highlights[0]}</p>
                            {"clients" in job && job.clients && (
                                <div className="mt-6">
                                    <p className="t-label">Accounts</p>
                                    <ul className="mt-2">
                                        {job.clients.map((c) => (
                                            <li
                                                key={c.name}
                                                className="grid gap-x-5 gap-y-1 border-t border-ink/25 py-3 sm:grid-cols-[10.5rem_minmax(0,1fr)]"
                                            >
                                                <p className="font-mono text-[12px] font-semibold uppercase leading-snug tracking-[0.05em] text-ink">
                                                    {c.name}
                                                    <span className="block font-normal text-muted">{c.role}</span>
                                                </p>
                                                <p className="text-[15px] leading-snug text-ink-soft">{c.signature}</p>
                                            </li>
                                        ))}
                                    </ul>
                                </div>
                            )}
                        </div>
                    </li>
                ))}
            </ol>

            <ChapterFooter id="career" />
        </div>
    );
}
