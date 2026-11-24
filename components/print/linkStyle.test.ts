import { describe, expect, test } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const css = readFileSync(join(process.cwd(), "app/globals.css"), "utf8");

function blocksFor(selector: string): string[] {
    const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const re = new RegExp(`(?:^|[\\n\\r}])\\s*${escaped}\\s*\\{([^}]*)\\}`, "g");
    return [...css.matchAll(re)].map((m) => m[1] ?? "");
}

describe("links", () => {
    test("a link's underline is drawn, not a background hack", () => {
        // the underline is a real underline on the link rule itself
        expect(css).toMatch(/\.link-rule[^{]*\{[^}]*text-decoration:\s*underline/);
        expect(css).toMatch(/\.link-rule[^{]*\{[^}]*text-decoration-thickness:\s*var\(--link-underline\)/);
        expect(css).toMatch(/\.link-rule[^{]*\{[^}]*text-decoration-color:\s*var\(--color-blue\)/);
        // and it is not faked with a background image
        expect(css).not.toMatch(/\.link-rule[^{]*\{[^}]*background-image/);
    });

    test("the underline has one size, and the link rules use it", () => {
        expect(css).toMatch(/--link-underline:\s*[\d.]+[a-z]*;/);
        // declared once, inside :root
        const declarations = css.match(/--link-underline\s*:/g) ?? [];
        expect(declarations).toHaveLength(1);
        expect(blocksFor(":root").join("\n")).toMatch(/--link-underline:\s*[\d.]+[a-z]*;/);
        // used, not merely declared
        expect(css).toContain("var(--link-underline)");
    });

    test(".ending-link and .idx-link both carry the real pressed-ink underline", () => {
        const endingBody = blocksFor(".ending-link").join("\n");
        expect(endingBody).toMatch(/text-decoration:\s*underline/);
        expect(endingBody).toMatch(/text-decoration-thickness:\s*var\(--link-underline\)/);
        expect(endingBody).not.toMatch(/background-image/);

        const idxLinkBody = blocksFor(".idx-link").join("\n");
        // .idx-link no longer hides its underline
        expect(idxLinkBody).not.toMatch(/text-decoration:\s*none/);
        expect(idxLinkBody).toMatch(/text-decoration:\s*underline/);
        expect(idxLinkBody).toMatch(/text-decoration-thickness:\s*var\(--link-underline\)/);
        expect(idxLinkBody).not.toMatch(/background-image/);

        // The pill inside .idx-link inherits the link's underline, while .idx-pill itself
        // stays un-underlined so the .idx-toggle button does not look like a link.
        const idxPillBody = blocksFor(".idx-pill").join("\n");
        expect(idxPillBody).toMatch(/text-decoration:\s*none/);
        const idxLinkPillBody = blocksFor(".idx-link .idx-pill").join("\n");
        expect(idxLinkPillBody).toMatch(/text-decoration:\s*inherit/);
    });
});
