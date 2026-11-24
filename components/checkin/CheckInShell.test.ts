import { describe, expect, test } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import CheckInShell from "./CheckInShell";

// `role="dialog"` and `aria-modal="true"` lived on the portal root in CheckIn.tsx,
// and a portal cannot be server-rendered — so the shell is rendered and the portal
// root's source is read.
const checkin = readFileSync(join(process.cwd(), "components/checkin/CheckIn.tsx"), "utf8");

const html = renderToStaticMarkup(
    CheckInShell({ titleId: "t", onClose: () => {}, children: createElement("form") }),
);

describe("CheckInShell", () => {
    test("it is a dismissible card, not a modal dialog", () => {
        expect(html).not.toContain('aria-modal="true"');
        expect(html).not.toContain('role="dialog"');
        expect(html).toContain("<aside");
        expect(html).toContain("checkin-card");
        expect(html).toContain('aria-labelledby="t"');
        expect(html).toContain("<form></form>");
    });

    test("the portal root is not a dialog and does not inert the page", () => {
        expect(checkin).not.toContain('role="dialog"');
        expect(checkin).not.toContain('aria-modal="true"');
        expect(checkin).not.toContain("inertOutside");
        expect(checkin).toContain("CheckInShell");
    });

    test("it can be closed without answering", () => {
        expect(html).toContain("checkin-close");
        expect(html).toContain('type="button"');
        expect(html).toContain("aria-label=");
    });

    test("the check-in auto-dismisses when #contact enters the viewport", () => {
        expect(checkin).toContain("IntersectionObserver");
        expect(checkin).toContain('getElementById("contact")');
    });
});
