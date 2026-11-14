import { Fragment, createElement, type ComponentType, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import type gsap from "gsap";
import ChapterTitle from "@/components/chapters/ChapterTitle";
import { revealMargin } from "./MaskReveal";
import { settlePlates } from "./Misregister";

describe("ChapterTitle", () => {
    // Children as createElement's own arguments, as JSX would pass them.
    const Title = ChapterTitle as ComponentType<{ id: string; className: string; children?: ReactNode }>;
    const html = renderToStaticMarkup(
        createElement(
            Title,
            { id: "career-title", className: "t-chapter mt-4" },
            createElement(Fragment, null, "Four teams, ", createElement("em", { className: "t-accent" }, "one year")),
        ),
    );

    it("is the section's h2, with the id that labels it", () => {
        expect(html).toMatch(/^<h2 id="career-title" class="t-chapter mt-4">/);
        expect(html).toMatch(/<\/h2>$/);
    });

    it("prints its words once, as they read (for crawlers and screen readers)", () => {
        expect(html.replace(/<[^>]+>/g, "")).toBe("Four teams, one year");
    });

    it("sets them in one mask, over one set of plates", () => {
        expect(html.match(/class="mask-line"/g)).toHaveLength(1);
        expect(html.match(/class="mask-line-inner"/g)).toHaveLength(1);
        expect(html.match(/class="misreg"/g)).toHaveLength(1);
        // The plates' offsets are inline, so their first frame (globals.css) needs no script.
        expect(html).toMatch(/--misreg-blue-dx:/);
    });
});

describe("ChapterTitle without plates", () => {
    const Title = ChapterTitle as ComponentType<{ id: string; className: string; plates?: boolean; children?: ReactNode }>;
    const html = renderToStaticMarkup(createElement(Title, { id: "skills-title", className: "t-title", plates: false }, "The type case"));

    it("still rises out of its mask, with no plates under it", () => {
        expect(html).toMatch(/^<h2 id="skills-title" class="t-title">/);
        expect(html.match(/class="mask-line"/g)).toHaveLength(1);
        expect(html).not.toMatch(/misreg/);
        expect(html.replace(/<[^>]+>/g, "")).toBe("The type case");
    });
});

describe("revealMargin", () => {
    it("cuts the bottom of the screen short, so a block counts once its top is above the line", () => {
        expect(revealMargin(0.88)).toBe("0px 0px -12% 0px");
        expect(revealMargin(1)).toBe("0px 0px 0% 0px");
        expect(revealMargin(0.5)).toBe("0px 0px -50% 0px");
    });
});

describe("settlePlates", () => {
    const timeline = () => ({ to: vi.fn() });

    it("settles both plates into register, from the given moment, a beat apart", () => {
        const tl = timeline();
        const plates = [{}, {}] as HTMLElement[];
        settlePlates(tl as unknown as gsap.core.Timeline, plates, 0.15);
        expect(tl.to).toHaveBeenCalledTimes(2);
        const [[targets1, vars1, at1], [targets2, vars2, at2]] = tl.to.mock.calls;
        expect(targets1).toEqual(plates);
        expect(targets2).toEqual(plates);
        expect(vars1).toMatchObject({ "--misreg-orange-t": 0 });
        expect(vars2).toMatchObject({ "--misreg-blue-t": 0 });
        expect(at1).toBeCloseTo(0.15);
        expect(at2).toBeCloseTo(0.23);
    });

    it("adds nothing when there are no plates", () => {
        const tl = timeline();
        settlePlates(tl as unknown as gsap.core.Timeline, [], 0);
        expect(tl.to).not.toHaveBeenCalled();
    });
});
