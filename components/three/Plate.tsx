"use client";

import type { ReactNode, Ref } from "react";
import SceneCanvas, { type SceneCanvasProps } from "./SceneCanvas";

// The frame every printed scene sits in: the scene (or its still) filling the stage, and
// a row of mono labels printed across its top, the plate's title in ink on the left and
// a note on the right. Anything else the plate carries (Downbeat's deck) comes in as
// children, over the scene.

type Props = SceneCanvasProps & {
    /** Top left, in ink: what the plate is. */
    title: ReactNode;
    /** Top right. */
    note: ReactNode;
    /** Print the note with tabular figures (a tempo, a count). */
    numericNote?: boolean;
    children?: ReactNode;
    ref?: Ref<HTMLDivElement>;
};

export default function Plate({ title, note, numericNote = false, children, ref, ...scene }: Props) {
    return (
        <div ref={ref} className="absolute inset-0">
            <SceneCanvas {...scene} />

            <div className="pointer-events-none absolute inset-x-0 top-0 flex items-start justify-between gap-4 p-4 sm:p-5">
                <p className="t-label t-label-ink">{title}</p>
                <p className={numericNote ? "t-label tabular-nums" : "t-label"}>{note}</p>
            </div>

            {children}
        </div>
    );
}
