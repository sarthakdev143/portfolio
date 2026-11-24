import { describe, expect, test } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import Opening from "./Opening";
import { OPENING_COPY } from "@/lib/copy";

// The scroll lock is applied by a call, not by a flag, so the honest assertion
// in a node environment is that the call is not there.
const flow = readFileSync(join(process.cwd(), "components/opening/OpeningFlow.tsx"), "utf8");

/** The opening's server markup, rendered on its own. */
function renderOpening(): string {
    return renderToStaticMarkup(createElement(Opening, { onDone: () => {} }));
}

/** Visible text as a crawler or screen reader sees it, with tags stripped and entities decoded. */
function plainText(html: string): string {
    return html
        .replace(/<[^>]+>/g, "")
        .replace(/&amp;/g, "&")
        .replace(/\s+/g, " ")
        .trim();
}

describe("the opening", () => {
    test("the page is scrollable before the check-in is answered", () => {
        expect(flow).not.toContain("lockPageScroll");
    });

    test("marks its section as the hero scene for the swarm", () => {
        const html = renderOpening();
        expect(html).toMatch(/<section[^>]*data-scene="hero"/);
        // The opening does not mount a canvas — the one stage lives in app/page.tsx.
        expect(html).not.toContain("<canvas");
    });

    test("renders the opening headline and proof without the character host", () => {
        const html = renderOpening();
        const text = plainText(html);
        const { lines, accent, end } = OPENING_COPY.headline;
        expect(text).toContain(`${lines.join(" ")} ${accent}${end}`);
        expect(text).toContain(OPENING_COPY.proof.join(" "));
        // The character host leaves the opening (it stays in the check-in and ending).
        expect(html).not.toContain("opening-host");
        expect(html).not.toContain("opening-figure");
        expect(html).not.toContain("opening-bubble");
    });
});
