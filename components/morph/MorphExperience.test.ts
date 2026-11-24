import { describe, expect, test } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import MorphExperience from "./MorphExperience";

// The swarm is a stage, not a page: it draws behind the content and reads the
// scene order from the DOM. So the render is bare — no RoleProvider, no jsdom,
// no JSX — and the markup it prints is the whole contract.
describe("MorphExperience", () => {
    const html = renderToStaticMarkup(
        createElement(
            MorphExperience,
            null,
            createElement("section", { "data-scene": "hero" }, "the name"),
        ),
    );

    test("the canvas is decorative", () => {
        expect(html).toContain("aria-hidden");
        expect(html).toContain("<canvas");
    });

    test("it renders the page's content", () => {
        expect(html).toContain('data-scene="hero"');
    });

    test("there is no custom cursor element", () => {
        expect(html).not.toContain("mx-cursor");
    });

    test("the canvas is behind the page, not over it", () => {
        // A z-0 canvas paints over every word of the page (see C4). A negative
        // z-index puts it behind the content and above the paper background.
        expect(html).toMatch(/<canvas[^>]*class="[^"]*-z-/);
    });

    test("it needs no role", () => {
        // Rendered with no RoleProvider above it: the swarm reads its order from
        // the DOM, so it has no role dependency (see C1).
        expect(html).toContain("<canvas");
    });
});
