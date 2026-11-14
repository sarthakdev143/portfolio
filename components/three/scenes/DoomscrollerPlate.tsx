"use client";

import Plate from "../Plate";
import type { PrintScene } from "../pipeline";

// Doomscroller's plate: a stack of phones dealt out into a fan (scenes/phones), each
// playing a generated Short with word-by-word captions. The frames are printed shapes on
// purpose: no footage, and no real creator's, channel's or platform's name or mark.

const load = async (): Promise<PrintScene> => {
    const { createPhonesScene } = await import("./phones");
    // Phones (a square plate, under 640px) get three phones with bigger captions.
    return createPhonesScene({ compact: window.innerWidth < 640 });
};

export default function DoomscrollerPlate() {
    return (
        <Plate
            load={load}
            track="plate"
            fallback="/scenes/doomscroller.webp"
            label="Five phones printed in blue halftone, fanned out like a hand of cards. Each screen plays a generated Short: a soft orange shape, two lines of captions with the spoken word in orange, and a progress bar."
            title={
                <>
                    Shorts<span className="t-slash" aria-hidden="true">/</span>Dealt out
                </>
            }
            note="Word by word"
        />
    );
}
