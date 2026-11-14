import { afterEach, describe, expect, it, vi } from "vitest";
import { LAZY_LAYOUT_ATTR } from "@/components/chapters/lazyLayout";
import { chaptersFor } from "@/lib/roles";
import { captureHold } from "./hold";

// The page, as captureHold sees it: <html> (with or without the lazy-layout mark) and
// the explorer's sections, each 1000px tall when laid out. Under the mark the chapters
// the reader hasn't reached yet hold a 1350px estimate instead.

const HEADER = 64;
const ESTIMATE = 1350;

function page(readingIndex: number) {
    const attrs = new Set<string>([LAZY_LAYOUT_ATTR]);
    const root = {
        hasAttribute: (a: string) => attrs.has(a),
        removeAttribute: (a: string) => void attrs.delete(a),
    };
    const ids = [...chaptersFor("explorer"), "skills", "contact"];
    /** Whether each measurement was taken with the page laid out for real. */
    const measuredLazy: boolean[] = [];
    const sections = ids.map((id, i) => ({
        id,
        getBoundingClientRect: () => {
            const lazy = attrs.has(LAZY_LAYOUT_ATTR);
            measuredLazy.push(lazy);
            // The reader sits 200px into section `readingIndex`; the ones above it were
            // laid out on the way down; the ones below it hold their estimate.
            let top = -200 - readingIndex * 1000;
            for (let j = 0; j < i; j++) top += lazy && j > readingIndex ? ESTIMATE : 1000;
            return { top };
        },
    }));
    vi.stubGlobal("document", { documentElement: root, querySelectorAll: () => sections });
    vi.stubGlobal("window", { innerHeight: 900 });
    vi.stubGlobal("getComputedStyle", () => ({ getPropertyValue: () => `${HEADER}px` }));
    return { attrs, measuredLazy };
}

afterEach(() => vi.unstubAllGlobals());

describe("captureHold", () => {
    it("lays the whole page out before measuring the reader's place", () => {
        // Explorer → Recruiter while reading 8x: Career, never laid out, moves above them.
        const { attrs, measuredLazy } = page(chaptersFor("explorer").indexOf("8x"));
        const hold = captureHold("explorer", "recruiter");
        expect(attrs.has(LAZY_LAYOUT_ATTR)).toBe(false);
        expect(measuredLazy.length).toBeGreaterThan(0);
        expect(measuredLazy.every((lazy) => !lazy)).toBe(true);
        expect(hold).toEqual({ id: "8x", top: -200 });
    });

    it("leaves a page laid out already as it is", () => {
        const { attrs } = page(0);
        attrs.delete(LAZY_LAYOUT_ATTR);
        expect(captureHold("explorer", "founder")).toEqual({ id: "8x", top: HEADER });
    });
});
