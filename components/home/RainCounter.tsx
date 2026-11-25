"use client";
// components/home/RainCounter.tsx
// The 8x chapter's count: one drop on the lake per merged PR, and this tallies them as
// they land. Without the lake (no WebGL2) it simply reads the total.
import { useSyncExternalStore } from "react";
import { lakeBus } from "@/components/world/bus";
import { EIGHTX_PRS } from "@/components/world/chapters";

export default function RainCounter({ days }: { days: number }) {
    const snap = useSyncExternalStore(lakeBus.subscribe, lakeBus.get, lakeBus.server);
    const n = snap.mode === "webgl" ? snap.rain : EIGHTX_PRS;
    return (
        <div className="rain">
            <p className="rain-n" aria-hidden="true">
                {String(n).padStart(3, "0")}
            </p>
            <p className="kicker">
                <span className="dim">/ {EIGHTX_PRS}</span> merged PRs <span className="dim">· in {days} days · one drop each</span>
            </p>
            <p className="sr-only">
                {EIGHTX_PRS} merged pull requests in {days} days.
            </p>
        </div>
    );
}
