"use client";

import Plate from "../Plate";
import { WIDE_STILL_SIZES } from "../SceneCanvas";
import type { PrintScene } from "../pipeline";

// 8x's plate: the support inbox Sarthak owned (scenes/inbox). Conversations fly in from
// both edges and settle into one column; past 70% each ticket is tagged. The labels are
// generic on purpose: no real 8x data, names or logos.

const load = async (): Promise<PrintScene> => {
    const { createInboxScene } = await import("./inbox");
    // Phones (a square plate, under 640px) get three wider conversations: five would
    // print their lines too thin to read through the screen.
    return createInboxScene(window.innerWidth < 640 ? { tickets: 3, bubbleAspect: 5 } : { tickets: 5 });
};

export default function InboxPlate() {
    return (
        <Plate
            load={load}
            track="plate"
            fallback="/scenes/8x.webp"
            fallbackSizes={WIDE_STILL_SIZES}
            label="Chat bubbles printed in blue halftone, settled into a single inbox column, each ticket stamped with an orange category tag."
            title={
                <>
                    Support<span className="t-slash" aria-hidden="true">/</span>One inbox
                </>
            }
            note="Auto-triaged"
        />
    );
}
