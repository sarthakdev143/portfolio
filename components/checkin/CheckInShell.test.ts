import { describe, expect, test } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { createElement, type ComponentType, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import CheckInShell, { type CheckInShellProps } from "./CheckInShell";

// `role="dialog"` and `aria-modal="true"` lived on the portal root in CheckIn.tsx,
// and a portal cannot be server-rendered — so the shell is rendered and the portal
// root's source and styles are read.
const checkin = readFileSync(join(process.cwd(), "components/checkin/CheckIn.tsx"), "utf8");
const globalsCss = readFileSync(join(process.cwd(), "app/globals.css"), "utf8");

// Children as createElement's own arguments, as JSX would pass them.
const Shell = CheckInShell as ComponentType<Omit<CheckInShellProps, "children"> & { children?: ReactNode }>;
const html = renderToStaticMarkup(
    createElement(Shell, { titleId: "t", onClose: () => {} }, createElement("form")),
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
        expect(checkin).not.toMatch(/\saria-modal\s*=/);
        expect(checkin).not.toContain("inertOutside");
        expect(checkin).toContain("CheckInShell");
    });

    test("the card paints above page content and strictly below the header (z-40)", () => {
        const match = globalsCss.match(/\.checkin\s*\{[^}]*z-index:\s*(\d+)\s*;/);
        const zIndex = match ? Number(match[1]) : Number.NaN;
        expect(zIndex).toBeGreaterThanOrEqual(30);
        expect(zIndex).toBeLessThan(40);
    });

    test("Escape ignores IME composition, modal overlays, and open header menus", () => {
        expect(checkin).toContain("e.isComposing");
        expect(checkin).toContain('[aria-modal="true"]');
        expect(checkin).toContain('header button[aria-expanded="true"]');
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
