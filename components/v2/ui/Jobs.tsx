"use client";
// components/v2/ui/Jobs.tsx
// The Experience beat's list: the five startups, newest first, each a row (when, where,
// as what) that lights with its jellyfish in the scene and opens to its line. The scene
// says which is lit with "v2:job" ({ i }: chronological, 0 the oldest … 4 now; -1 none);
// a row asks for its own with "v2:job-select" (Stage hands it to the scene, whose jellyfish
// then sends its light down again). The rows are buttons: the keyboard's way in.
import { useEffect, useState } from "react";
import { JOBS } from "@/lib/dive";

/** "Apr – Sep 2026" → "2026"; "Now" stays. */
const year = (period: string) => (/now/i.test(period) ? "Now" : (period.match(/\d{4}/g)?.pop() ?? period));

export default function Jobs() {
    const [lit, setLit] = useState(-1);
    useEffect(() => {
        const on = (e: Event) => setLit((e as CustomEvent<{ i: number }>).detail?.i ?? -1);
        window.addEventListener("v2:job", on);
        return () => window.removeEventListener("v2:job", on);
    }, []);
    const n = JOBS.length;
    return (
        <ol className="v2-jobs" aria-label="Where I've worked, newest first">
            {JOBS.map((j, k) => {
                // JOBS runs newest first; the scene counts from the oldest.
                const i = n - 1 - k;
                const on = lit === i;
                return (
                    <li key={j.company} className="v2-job" style={{ ["--i" as string]: k }} data-lit={on ? "" : undefined} data-now={k === 0 ? "" : undefined}>
                        <button type="button" aria-expanded={on} onClick={() => window.dispatchEvent(new CustomEvent("v2:job-select", { detail: { i } }))}>
                            <span className="v2-mono v2-job-when">{year(j.period)}</span>
                            <span className="v2-job-name">{j.company}</span>
                            <span className="v2-mono v2-job-role">{j.role}</span>
                        </button>
                        <div className="v2-job-more">
                            <p>{j.line}</p>
                        </div>
                    </li>
                );
            })}
        </ol>
    );
}
