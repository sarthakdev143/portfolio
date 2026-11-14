"use client";

import Plate from "../Plate";
import { WIDE_STILL_SIZES } from "../SceneCanvas";
import type { PrintScene } from "../pipeline";

// OSS-Scout's plate: a magnifier working down a printed page of code (scenes/magnifier).
// Each bug glows orange as the lens finds it, then inks in, fixed, with a proof tick in
// the margin; once the last is fixed the pull request slides in. The code is abstract on
// purpose: bars, not source text, and no real repository's name or logo.

const load = async (): Promise<PrintScene> => {
    const { createMagnifierScene } = await import("./magnifier");
    // Phones (a square plate, under 640px) get a coarser page with heavier lines.
    return createMagnifierScene({ compact: window.innerWidth < 640 });
};

export default function OssScoutPlate() {
    return (
        <Plate
            load={load}
            track="plate"
            fallback="/scenes/oss-scout.webp"
            fallbackSizes={WIDE_STILL_SIZES}
            label="A magnifying glass printed in blue halftone over a page of abstract code: five fixed lines each carry an orange tick in the margin, and a pull request card with an orange check sits in the corner."
            title={
                <>
                    Open source<span className="t-slash" aria-hidden="true">/</span>Bug sweep
                </>
            }
            note="Test first"
        />
    );
}
