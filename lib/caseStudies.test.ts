import { existsSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { CASE_STUDIES, caseStudyFor, caseStudyPath, diagramFor, nextCaseStudy } from "./caseStudies";
import { describe as describeDiagram } from "@/lib/schematic";
import { FLAGSHIP_IDS } from "./roles";
import { PERSON_ID, caseStudyJsonLd } from "./seo";
import { SITE_CONFIG } from "./config";

const text = (c: (typeof CASE_STUDIES)[number]) =>
    JSON.stringify([c.description, c.kicker, c.headline, c.lede, c.facts, c.sections, c.card]);

describe("case studies", () => {
    it("has exactly one page per flagship, in the flagships' order", () => {
        expect(CASE_STUDIES.map((c) => c.slug)).toEqual([...FLAGSHIP_IDS]);
    });

    it("gives every page a title and description that fit a search result, and no two alike", () => {
        for (const c of CASE_STUDIES) {
            expect(c.seoTitle.length, c.seoTitle).toBeLessThanOrEqual(60);
            expect(c.seoTitle.endsWith(SITE_CONFIG.name), c.seoTitle).toBe(true);
            expect(c.description.length, c.description).toBeGreaterThanOrEqual(70);
            expect(c.description.length, c.description).toBeLessThanOrEqual(160);
        }
        expect(new Set(CASE_STUDIES.map((c) => c.seoTitle)).size).toBe(CASE_STUDIES.length);
        expect(new Set(CASE_STUDIES.map((c) => c.description)).size).toBe(CASE_STUDIES.length);
    });

    it("starts each h1 with the project's name and marks one accent", () => {
        for (const c of CASE_STUDIES) {
            expect(c.headline.startsWith(`${c.name}:`), c.headline).toBe(true);
            expect(c.headline.match(/\*/g)?.length, c.headline).toBe(2);
        }
    });

    it("the old plate art is gone", () => {
        expect(existsSync(join(process.cwd(), "public", "scenes"))).toBe(false);
    });

    it("the still frame is the schematic, so a case study carries no plate image", () => {
        for (const cs of CASE_STUDIES) {
            expect("image" in cs).toBe(false);
        }
    });

    it("the schematic's own sentence is the text alternative", () => {
        for (const cs of CASE_STUDIES) {
            const alt = describeDiagram(diagramFor(cs.slug));
            expect(alt.length, cs.slug).toBeGreaterThan(40);
            expect(alt, cs.slug).toMatch(/\w/);
        }
    });

    it("links out only over https", () => {
        for (const l of CASE_STUDIES.flatMap((c) => c.links)) expect(l.href).toMatch(/^https:\/\//);
    });

    it("keeps the 8x numbers on the 8x page", () => {
        for (const c of CASE_STUDIES) {
            if (c.slug !== "8x") expect(text(c), c.slug).not.toContain("273");
        }
        expect(text(caseStudyFor("8x")!)).toContain("273");
    });

    it("never overstates (the copy rules the site follows)", () => {
        for (const c of CASE_STUDIES) {
            const t = text(c).toLowerCase();
            expect(t, c.slug).not.toMatch(/\bsole\b|e2e|end-to-end tests|confidentiality|no one at the controls|by night/);
            expect(t, c.slug).not.toMatch(/2008|years old|\bage\b/);
        }
        const scout = text(caseStudyFor("oss-scout")!).toLowerCase();
        expect(scout).toContain("by default");
        expect(scout).toContain("approval");
        expect(caseStudyFor("oss-scout")!.card.line1).not.toMatch(/autopilot/i);
    });

    it("keeps each preview card's lines short enough to print on one line each", () => {
        for (const c of CASE_STUDIES) {
            // A guard, not a guarantee: wide capitals (M, W, O) wrap sooner, so a new
            // line still needs a look at /work/<slug>/opengraph-image. (All four were
            // checked by eye; the longest, OSS-Scout's 21, prints on one line.)
            expect(c.card.line1.length, c.card.line1).toBeLessThanOrEqual(21);
            expect(c.card.line2.length, c.card.line2).toBeLessThanOrEqual(19);
            expect(c.card.line1, "brand casing").not.toContain("8X");
        }
    });

    it("wraps the next link round to the first page", () => {
        expect(nextCaseStudy("8x").slug).toBe("downbeat");
        expect(nextCaseStudy("doomscroller").slug).toBe("8x");
    });
});

describe("case study JSON-LD", () => {
    it("is an article by him, with a two-step breadcrumb back home", () => {
        for (const c of CASE_STUDIES) {
            const [article, crumbs] = caseStudyJsonLd(c)["@graph"] as Record<string, unknown>[];
            const url = `${SITE_CONFIG.url}${caseStudyPath(c.slug)}`;
            expect(article["@type"]).toBe("Article");
            expect(article.url).toBe(url);
            expect(article.image).toBe(`${SITE_CONFIG.url}${caseStudyPath(c.slug)}/opengraph-image`);
            expect(article.author).toEqual({ "@id": PERSON_ID });
            expect(crumbs.itemListElement).toEqual([
                { "@type": "ListItem", position: 1, name: SITE_CONFIG.name, item: SITE_CONFIG.url },
                { "@type": "ListItem", position: 2, name: c.name, item: url },
            ]);
        }
    });

    it("files Downbeat as a web app and the open-source ones by their repositories", () => {
        const about = (slug: string) => (caseStudyJsonLd(caseStudyFor(slug)!)["@graph"][0] as { about: Record<string, unknown> }).about;
        expect(about("8x")).toEqual({ "@type": "Organization", name: "8x" });
        expect(about("downbeat")["@type"]).toBe("WebApplication");
        expect(about("oss-scout")).toEqual({
            "@type": "SoftwareSourceCode",
            name: "OSS-Scout",
            codeRepository: "https://github.com/sarthakdev143-lite/oss-scout",
        });
    });
});
