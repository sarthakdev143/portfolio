import type { ReactNode } from "react";
import type { ChapterId } from "@/lib/roles";

/** Display names. Brand casing is kept where it matters ("8x", never "8X"). */
export const CHAPTER_NAMES: Record<ChapterId, string> = {
    "8x": "8x",
    downbeat: "Downbeat",
    "oss-scout": "OSS-Scout",
    doomscroller: "Doomscroller",
    career: "Career",
    origins: "Origins",
    index: "Index",
};

/** The running head every chapter opens with: "02 / DOWNBEAT ———— meta". */
export default function ChapterLabel({ no, name, meta }: { no: ReactNode; name: string; meta?: ReactNode }) {
    // Mono labels are uppercase, except brand names that are lowercase by design.
    const keepCase = name !== name.toUpperCase() && name === name.toLowerCase();
    return (
        <div className="flex items-center gap-4">
            <p className="t-label t-label-ink shrink-0">
                <span className="tabular-nums">{no}</span>
                <span className="t-slash" aria-hidden="true">/</span>
                <span className={keepCase ? "normal-case" : undefined}>{name}</span>
            </p>
            <span aria-hidden="true" className="h-px min-w-6 flex-1 bg-ink/30" />
            {meta && <p className="t-label hidden shrink-0 sm:block">{meta}</p>}
        </div>
    );
}
