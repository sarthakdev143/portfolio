// components/world/bus.ts
// The few facts the page and the HUD need from the lake (which chapter, the lake's
// clock, the ink colour, the rain count), published only when they change, plus what
// the page tells the lake back (what's hovered). Plain module state: one lake per page.
import type { ChapterId } from "./chapters";

export type LakeSnapshot = {
    /** False until the first frame is drawn (or forever, when WebGL2 is missing). */
    live: boolean;
    /** "off" when the page fell back to CSS (no WebGL2, or the shader failed). */
    mode: "pending" | "webgl" | "off";
    chapter: ChapterId;
    index: number;
    /** HUD ink: dark on a light sky, light on a dark one. */
    ink: "dark" | "light";
    /** Minutes on the lake's clock, rounded. */
    minutes: number;
    /** 8x's drops landed so far. */
    rain: number;
    /** Which step of a stepped chapter (the record) is in view. */
    step: number;
    /** The whole page's scroll, 0–1 (the scrubber). */
    progress: number;
};

const SERVER: LakeSnapshot = { live: false, mode: "pending", chapter: "hero", index: 0, ink: "dark", minutes: 372, rain: 0, step: 0, progress: 0 };

let snap: LakeSnapshot = SERVER;
const listeners = new Set<() => void>();

export const lakeBus = {
    get: () => snap,
    server: () => SERVER,
    subscribe(fn: () => void) {
        listeners.add(fn);
        return () => {
            listeners.delete(fn);
        };
    },
    set(next: Partial<LakeSnapshot>) {
        let changed = false;
        for (const k of Object.keys(next) as (keyof LakeSnapshot)[]) {
            if (snap[k] !== next[k]) {
                changed = true;
                break;
            }
        }
        if (!changed) return;
        snap = { ...snap, ...next };
        for (const fn of listeners) fn();
    },
};

/** What the page tells the lake. Read every frame; written on hover. */
export const lakeInput = {
    hover: null as string | null,
};

/** The index row being looked at (null: none), for the lake to raise its name. */
export function setLakeHover(slug: string | null) {
    lakeInput.hover = slug;
}
