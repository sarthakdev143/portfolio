import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, test } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import MorphExperience from "./MorphExperience";

// The swarm is a stage, not a page: it draws behind the content and reads the
// scene order from the DOM. So the render is bare — no RoleProvider, no jsdom,
// no JSX — and the markup it prints is the whole contract.
//
// Each test renders its own copy, so a render that throws fails the test that
// asked for it and leaves the others to speak for themselves.

/** The swarm's markup, rendered on its own: no RoleProvider above it. */
function renderSwarm(): string {
    return renderToStaticMarkup(
        createElement(
            MorphExperience,
            null,
            createElement("section", { "data-scene": "hero" }, "the name"),
        ),
    );
}

describe("MorphExperience", () => {
    test("the canvas is decorative", () => {
        const html = renderSwarm();
        expect(html).toContain("aria-hidden");
        expect(html).toContain("<canvas");
    });

    test("it renders the page's content", () => {
        expect(renderSwarm()).toContain('data-scene="hero"');
    });

    test("there is no custom cursor element", () => {
        expect(renderSwarm()).not.toContain("mx-cursor");
    });

    test("the canvas is behind the page, not over it", () => {
        // A z-0 canvas paints over every word of the page (see C4). A negative
        // z-index puts it behind the content and above the paper background.
        expect(renderSwarm()).toMatch(/<canvas[^>]*class="[^"]*-z-/);
    });

    test("the canvas fills the viewport for the whole scroll", () => {
        // `fixed` is what keeps the canvas filling the viewport as the reader
        // scrolls. `absolute` would anchor it to the root's top and scroll
        // away with the document, leaving the lower two thirds of the page with
        // no swarm at all.
        expect(renderSwarm()).toMatch(/<canvas[^>]*class="[^"]*fixed[^"]*"/);
    });

    test("it renders without a RoleProvider", () => {
        // The swarm reads its order from the DOM, so it asks for no role (see
        // C1). This is the test that says so: the render above the fold has no
        // RoleProvider, and a swarm that reached for one would throw here
        // rather than quietly rendering the wrong chapter.
        let failure: unknown = null;
        let html = "";
        try {
            html = renderSwarm();
        } catch (error: unknown) {
            failure = error;
        }
        expect(failure).toBeNull();
        // And nothing the role would have supplied reaches the page.
        expect(html).not.toContain("data-role");
        expect(html).not.toMatch(/\srole=/);
    });

    test("the root marks data-swarm live on startup and fallback when WebGL fails", () => {
        // Server HTML stays neutral (no data-swarm attribute) so normal WebGL loads
        // show zero 2D SVG flicker behind particles while the stage initializes.
        expect(renderSwarm()).not.toContain("data-swarm");

        const source = readFileSync(path.resolve(__dirname, "MorphExperience.tsx"), "utf8");
        expect(source).toContain('root.setAttribute("data-swarm", "live")');
        expect(source).toContain('root.setAttribute("data-swarm", "fallback")');
        expect(source).toContain('root.removeAttribute("data-swarm")');
    });
});
