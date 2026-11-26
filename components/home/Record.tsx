"use client";
// components/home/Record.tsx
// The record, read by moonlight, one role at a time: as you scroll, each company rises
// out of the lake and its lantern lights (Augment's accounts light around it), while
// this holds the role. The last step is school. Without the lake every role stacks.
import { useSyncExternalStore } from "react";
import { EDUCATION, EXPERIENCE_DATA } from "@/lib/config";
import { caseStudyPath } from "@/lib/caseStudies";
import { RECORD_HONOURS, RECORD_LINES } from "@/lib/copy";
import { lakeBus } from "@/components/world/bus";
import { RECORD_STEPS, chapterIndex } from "@/components/world/chapters";
import Cased from "./Cased";
import Words from "./Words";

const short = (period: string) => period.replace(/([A-Z][a-z]+) (\d{4})/g, (_, m: string, y: string) => `${m.slice(0, 3)} ${y}`).replace(" — ", " – ");

export default function Record() {
    const snap = useSyncExternalStore(lakeBus.subscribe, lakeBus.get, lakeBus.server);
    const at = chapterIndex("record");
    const active = snap.chapter === "record" ? snap.step : snap.index > at ? RECORD_STEPS - 1 : 0;
    const school = EDUCATION[0];
    return (
        <div className="ch-stick">
            <div className="frame record-stack">
                {EXPERIENCE_DATA.map((job, i) => (
                    <article key={job.company} className="record-card" data-on={i === active}>
                        <p className="kicker">
                            <Cased text={job.company} /> <span className="dim">· {short(job.period)}</span>
                        </p>
                        <h3 className="title">
                            <Words text={job.role} />
                        </h3>
                        <p className="line">{RECORD_LINES[job.company] ?? job.highlights[0]}</p>
                        {i === 0 && (
                            <div className="links">
                                <a className="cta cta-quiet" href={caseStudyPath("8x")} data-scramble-hover="">
                                    Case study <span className="arr" aria-hidden="true">→</span>
                                </a>
                            </div>
                        )}
                    </article>
                ))}
                <article className="record-card" data-on={active === RECORD_STEPS - 1}>
                    <p className="kicker">
                        Studying <span className="dim">· {school.period.replace(" — ", "–")}</span>
                    </p>
                    <h3 className="title">
                        <Words text={school.degree.replace(" — ", ", ")} />
                    </h3>
                    <p className="line">
                        {school.institution}. {RECORD_HONOURS}.
                    </p>
                </article>
            </div>
        </div>
    );
}
