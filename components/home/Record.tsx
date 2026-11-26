"use client";
// components/home/Record.tsx
// The record, read by moonlight, one role at a time: as you scroll, each company rises
// out of the lake and its lantern lights (Augment's three accounts light around it),
// while this panel holds the role. The last step is the coda: school, honours, tools.
// Without the lake (no WebGL2) every role simply stacks.
import { useSyncExternalStore } from "react";
import { ACHIEVEMENTS, EDUCATION, EXPERIENCE_DATA, SKILLS } from "@/lib/config";
import { caseStudyPath } from "@/lib/caseStudies";
import { lakeBus } from "@/components/world/bus";
import { RECORD_STEPS, chapterIndex } from "@/components/world/chapters";
import Cased from "./Cased";

const pad = (n: number) => String(n).padStart(2, "0");

export default function Record({ no, total }: { no: string; total: string }) {
    const snap = useSyncExternalStore(lakeBus.subscribe, lakeBus.get, lakeBus.server);
    const at = chapterIndex("record");
    const active = snap.chapter === "record" ? snap.step : snap.index > at ? RECORD_STEPS - 1 : 0;
    const roles = EXPERIENCE_DATA.length;
    return (
        <div className="ch-stick">
            <div className="panel record-panel">
                <p className="kicker">
                    {no}{" "}
                    <span className="dim">
                        / {total} — Record · {active < roles ? `role ${pad(active + 1)} of ${pad(roles)}` : "school, honours, tools"}
                    </span>
                </p>
                <ol className="steps-pips" aria-hidden="true">
                    {Array.from({ length: RECORD_STEPS }, (_, i) => (
                        <li key={i} data-on={i === active} data-past={i < active} />
                    ))}
                </ol>
                <div className="record-stack">
                    {EXPERIENCE_DATA.map((job, i) => (
                        <article key={job.company} className="record-card" data-on={i === active}>
                            <p className="kicker">
                                <Cased text={job.company} /> <span className="dim">· {job.period.replace(" — ", " – ")}</span>
                            </p>
                            <h3 className="title">{job.role}</h3>
                            <p className="kicker dim">{job.location}</p>
                            <p className="body">{job.highlights[0]}</p>
                            {"clients" in job && job.clients && (
                                <ul className="clients">
                                    {job.clients.map((c) => (
                                        <li key={c.name}>
                                            <span className="kicker">{c.name}</span>
                                            <span className="body small dim">{c.signature}</span>
                                        </li>
                                    ))}
                                </ul>
                            )}
                            {i === 0 && (
                                <a className="cta cta-quiet" href={caseStudyPath("8x")}>
                                    The <Cased text="8x" /> case study <span aria-hidden="true">→</span>
                                </a>
                            )}
                        </article>
                    ))}
                    <article className="record-card record-coda" data-on={active === RECORD_STEPS - 1}>
                        <h3 className="title">
                            School, honours, <em>tools.</em>
                        </h3>
                        <div className="coda-grid">
                            <section>
                                <h4 className="kicker dim">Education</h4>
                                {EDUCATION.map((e) => (
                                    <p key={e.degree} className="body small">
                                        <span className="strong">{e.degree}</span>
                                        <br />
                                        <span className="dim">
                                            {e.institution} · {e.period} · {e.note}
                                        </span>
                                    </p>
                                ))}
                            </section>
                            <section>
                                <h4 className="kicker dim">Honours</h4>
                                {ACHIEVEMENTS.map((a) => (
                                    <p key={a} className="body small">
                                        {a.split(" — elected")[0]}
                                    </p>
                                ))}
                            </section>
                            <section className="coda-tools">
                                <h4 className="kicker dim">Tools</h4>
                                <dl>
                                    {SKILLS.map((s) => (
                                        <div key={s.category}>
                                            <dt className="kicker">{s.category}</dt>
                                            <dd className="small dim">{s.items.join(" · ")}</dd>
                                        </div>
                                    ))}
                                </dl>
                            </section>
                        </div>
                    </article>
                </div>
            </div>
        </div>
    );
}
