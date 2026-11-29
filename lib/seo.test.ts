import { describe, expect, it } from "vitest";
import { SITE_CONFIG } from "./config";
import { profilePageJsonLd, serializeJsonLd, siteJsonLd } from "./seo";

type Node = Record<string, unknown> & { "@type": string };
const graph = siteJsonLd()["@graph"] as Node[];
const byType = (t: string) => graph.find((n) => n["@type"] === t)!;

describe("site JSON-LD", () => {
    it("describes the person and the site on every page; the profile page is the home page's own", () => {
        const person = byType("Person");
        const site = byType("WebSite");
        const page = (profilePageJsonLd()["@graph"] as Node[]).find((n) => n["@type"] === "ProfilePage")!;
        expect(graph.map((n) => n["@type"])).toEqual(["Person", "WebSite"]);
        expect(page.url).toBe(SITE_CONFIG.url);
        expect(person.name).toBe("Sarthak Parulekar");
        expect(person.givenName).toBe("Sarthak");
        expect(person.familyName).toBe("Parulekar");
        expect(person.url).toBe(SITE_CONFIG.url);
        expect(page.mainEntity).toEqual({ "@id": person["@id"] });
        expect(page.isPartOf).toEqual({ "@id": site["@id"] });
        expect(site.author).toEqual({ "@id": person["@id"] });
    });

    it("lists his projects and the pull requests merged under his name", () => {
        const nodes = profilePageJsonLd()["@graph"] as Node[];
        const lists = nodes.filter((n) => n["@type"] === "ItemList") as (Node & { itemListElement: { item: Node }[] })[];
        expect(lists).toHaveLength(2);
        const projects = lists[0].itemListElement.map((e) => e.item.name);
        expect(projects.slice(0, 3)).toEqual(["OSS-Scout", "Doomscroller", "Unkneel"]);
        expect(projects).toContain("Toolwarden");
        expect(projects).not.toContain("YT Automation Factory");
        expect(lists[1].itemListElement.every((e) => String(e.item.url).startsWith("https://github.com/"))).toBe(true);
    });

    it("links his other profiles so search engines can join them up", () => {
        expect(byType("Person").sameAs).toEqual([SITE_CONFIG.socials.github, SITE_CONFIG.socials.linkedin]);
    });

    it("names only the current employer, without the programme name", () => {
        expect(byType("Person").worksFor).toEqual([{ "@type": "Organization", name: "iMerit" }]);
    });

    it("files the finished school as alma mater and the current degree as an affiliation", () => {
        const person = byType("Person");
        expect(person.alumniOf).toEqual([{ "@type": "EducationalOrganization", name: "Little Wonders Convent School" }]);
        expect(person.affiliation).toEqual([
            { "@type": "EducationalOrganization", name: "Patel College of Science and Technology" },
        ]);
    });

    it("never publishes a birth date or age", () => {
        const json = JSON.stringify(siteJsonLd());
        expect(json).not.toMatch(/birth|2008|"age"/i);
    });
});

describe("serializeJsonLd", () => {
    it("escapes < so a string can't close the script tag", () => {
        const out = serializeJsonLd({ x: "</script><script>alert(1)</script>" });
        expect(out).not.toContain("<");
        expect(JSON.parse(out)).toEqual({ x: "</script><script>alert(1)</script>" });
    });
});

describe("search snippet", () => {
    it("keeps the meta description short enough not to be cut off (≤ 160 chars)", () => {
        expect(SITE_CONFIG.description.length).toBeGreaterThanOrEqual(70);
        expect(SITE_CONFIG.description.length).toBeLessThanOrEqual(160);
        expect(SITE_CONFIG.description).toContain(SITE_CONFIG.name);
    });

    it("keeps the title within what results show (≤ 60 chars) and leads with the name", () => {
        expect(SITE_CONFIG.title.length).toBeLessThanOrEqual(60);
        expect(SITE_CONFIG.title.startsWith(SITE_CONFIG.name)).toBe(true);
    });
});
