"use client";
// components/v2/ui/Jobs.tsx
// The Experience beat's words for the medallions: the three companies as buttons (the
// medallions' keyboard and screen-reader way in, and a second way to pick one), and, for
// the one picked, its role, dates and what I did there. The 3D medallions announce what's
// picked with "v2:job" ({ i }: 0 Augment, 1 8x, 2 iMerit, -1 none); the buttons ask with
// "v2:job-select" (Stage hands it to the scene).
import { useEffect, useState } from "react";
import { JOBS } from "@/lib/dive";

/** Newest first, as the statement reads; i is the medallion's index in the scene. */
const ORDER = [
    { i: 2, company: "iMerit" },
    { i: 1, company: "8x" },
    { i: 0, company: "Augment Infotech" },
];

export default function Jobs() {
    const [active, setActive] = useState(-1);
    useEffect(() => {
        const on = (e: Event) => setActive((e as CustomEvent<{ i: number }>).detail?.i ?? -1);
        window.addEventListener("v2:job", on);
        return () => window.removeEventListener("v2:job", on);
    }, []);
    const picked = ORDER.find((o) => o.i === active);
    const job = picked ? JOBS.find((j) => j.company === picked.company) : undefined;
    return (
        <div className="v2-jobs">
            <ul className="v2-jobs-list" aria-label="Where I've worked">
                {ORDER.map((o) => (
                    <li key={o.i}>
                        <button
                            type="button"
                            className="v2-mono v2-link"
                            aria-pressed={active === o.i}
                            onClick={() => window.dispatchEvent(new CustomEvent("v2:job-select", { detail: { i: o.i } }))}
                        >
                            {o.company}
                        </button>
                    </li>
                ))}
            </ul>
            <div className="v2-job-card" aria-live="polite">
                {job ? (
                    <div key={active} className="v2-job-in">
                        <p className="v2-mono v2-job-role">
                            {job.role} · {job.period}
                        </p>
                        <p className="v2-job-line">{job.line}</p>
                    </div>
                ) : (
                    <p key="hint" className="v2-mono v2-job-hint v2-job-in">
                        Pick a medallion
                    </p>
                )}
            </div>
        </div>
    );
}
