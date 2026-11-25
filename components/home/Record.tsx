"use client";
// components/home/Record.tsx
// The record, read by moonlight: every role (each one a lantern far out on the water
// that answers when you point at it), then school, honours and the tools.
import { ACHIEVEMENTS, EDUCATION, EXPERIENCE_DATA, SKILLS } from "@/lib/config";
import { caseStudyPath } from "@/lib/caseStudies";
import { lakeInput } from "@/components/world/bus";

export default function Record({ no, total }: { no: string; total: string }) {
    const point = (i: number | null) => {
        lakeInput.recordHover = i;
    };
    return (
        <div className="record">
            <header className="record-head">
                <p className="kicker">
                    {no} <span className="dim">/ {total} — Record</span>
                </p>
                <h2 className="title">
                    Four startups in, <em>still shipping.</em>
                </h2>
            </header>
            <div className="record-grid">
                <ol className="roles" onPointerLeave={() => point(null)}>
                    {EXPERIENCE_DATA.map((job, i) => (
                        <li key={job.company} className="role" onPointerEnter={() => point(i)} onFocus={() => point(i)} onBlur={() => point(null)}>
                            <div className="role-top">
                                <h3 className="role-co">{job.company}</h3>
                                <p className="kicker dim">{job.period.replace(" — ", " – ")}</p>
                            </div>
                            <p className="kicker">
                                {job.role} <span className="dim">· {job.location}</span>
                            </p>
                            <p className="body">{job.highlights[0]}</p>
                            {"clients" in job && job.clients && (
                                <ul className="clients">
                                    {job.clients.map((c) => (
                                        <li key={c.name}>
                                            <span className="kicker">{c.name}</span>
                                            <span className="body small">{c.signature}</span>
                                        </li>
                                    ))}
                                </ul>
                            )}
                            {i === 0 && (
                                <a className="cta cta-quiet" href={caseStudyPath("8x")}>
                                    The 8x case study <span aria-hidden="true">→</span>
                                </a>
                            )}
                        </li>
                    ))}
                </ol>
                <aside className="record-side">
                    <section>
                        <h3 className="kicker dim">Education</h3>
                        <ul className="plain">
                            {EDUCATION.map((e) => (
                                <li key={e.degree}>
                                    <p className="body strong">{e.degree}</p>
                                    <p className="body small dim">{e.institution}</p>
                                    <p className="kicker dim">
                                        {e.period} · {e.note}
                                    </p>
                                </li>
                            ))}
                        </ul>
                    </section>
                    <section>
                        <h3 className="kicker dim">Honours</h3>
                        <ul className="plain">
                            {ACHIEVEMENTS.map((a) => (
                                <li key={a} className="body small">
                                    {a}
                                </li>
                            ))}
                        </ul>
                    </section>
                    <section>
                        <h3 className="kicker dim">Tools</h3>
                        <dl className="skills">
                            {SKILLS.map((s) => (
                                <div key={s.category}>
                                    <dt className="kicker">{s.category}</dt>
                                    <dd className="body small dim">{s.items.join(" · ")}</dd>
                                </div>
                            ))}
                        </dl>
                    </section>
                </aside>
            </div>
        </div>
    );
}
