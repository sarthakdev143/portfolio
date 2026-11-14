"use client";

import SceneCanvas from "../SceneCanvas";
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
        <div className="absolute inset-0">
            <SceneCanvas
                load={load}
                track="plate"
                fallback="/scenes/8x.webp"
                label="Chat bubbles printed in blue halftone, settled into a single inbox column, each ticket stamped with an orange category tag."
            />

            <div className="pointer-events-none absolute inset-x-0 top-0 flex items-start justify-between gap-4 p-4 sm:p-5">
                <p className="t-label t-label-ink">
                    Support<span className="t-slash" aria-hidden="true">/</span>One inbox
                </p>
                <p className="t-label">Auto-triaged</p>
            </div>
        </div>
    );
}
