import { readFileSync } from "node:fs";
import path from "node:path";
import { createElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, test } from "vitest";
import { orderFromScenes, WIDE_MIN_PX } from "@/components/morph/stage";
import RoleProvider from "@/components/role/RoleProvider";
import { EIGHTX_DIAGRAM } from "@/lib/config";
import { SCENES, type SceneCopy } from "@/lib/copy";
import {
    FLAGSHIP_IDS,
    ROLES,
    chaptersFor,
    isFlagship,
    type ChapterId,
    type FlagshipId,
    type Role,
} from "@/lib/roles";
import Flagship from "./Flagship";
import Path from "./Path";
import PathOrder from "./PathOrder";

function renderFlagship(id: FlagshipId): string {
    return renderToStaticMarkup(createElement(RoleProvider, null, createElement(Flagship, { id })));
}

function sceneFor(id: FlagshipId): SceneCopy {
    const found = SCENES.find((s) => s.id === id);
    if (!found) throw new Error(`missing SCENES entry for "${id}"`);
    return found;
}

const EXPECTED_STATS: Record<FlagshipId, string> = {
    "8x": "273",
    downbeat: "~3 s",
    "oss-scout": "OWASP",
    doomscroller: "1,100+",
};

function sectionTags(html: string): { id: string; scene: string | null }[] {
    const tags = html.match(/<section\b[^>]*>/g) ?? [];
    return tags.map((tag) => {
        const idMatch = /\bid="([^"]+)"/.exec(tag);
        const sceneMatch = /\bdata-scene="([^"]+)"/.exec(tag);
        return { id: idMatch ? idMatch[1] : "", scene: sceneMatch ? sceneMatch[1] : null };
    });
}

describe("Flagship", () => {
    test("the 8x scene renders all 6 agent graph steps and caption as text", () => {
        const html = renderFlagship("8x");
        const nodes = "nodes" in EIGHTX_DIAGRAM ? EIGHTX_DIAGRAM.nodes : [];
        expect(nodes.map((n) => n.label)).toEqual([
            "PLAN",
            "WORKTREE",
            "CI",
            "AI REVIEW",
            "SEC AUDIT",
            "MERGE",
        ]);
        for (const n of nodes) expect(html).toContain(n.label);
        expect(html).toContain(EIGHTX_DIAGRAM.caption);
    });

    test.each(FLAGSHIP_IDS)(
        "%s carries its SCENES copy in server HTML with one accessible case-study link, no plate caption and no canvas",
        (id) => {
            const html = renderFlagship(id);
            const scene = sceneFor(id);
            expect(html).toContain(scene.name);
            expect(html).toContain(scene.line);
            expect(html).toContain(EXPECTED_STATS[id]);
            expect(html).toContain(scene.stat.label);
            expect(html.split(`href="${scene.href}"`).length - 1).toBe(1);
            expect(html).toContain(`<span class="sr-only"> for ${scene.name}</span>`);
            expect(html).not.toContain("Plate ");
            expect(html).not.toContain("<canvas");
        },
    );

    test.each(FLAGSHIP_IDS)(
        "%s renders its 2D ProjectSchematic fallback inside the bay and polishes its case-study link",
        (id) => {
            const html = renderFlagship(id);
            const scene = sceneFor(id);

            // 2D fallback schematic sits inside the bay (not hidden from AT by aria-hidden)
            expect(html).toContain('class="flagship-fallback"');
            expect(html).not.toMatch(/aria-hidden="true"[^>]*class="flagship-stage-aperture/);
            expect(html).toMatch(/class="flagship-fallback"><svg[^>]*role="img"[^>]*class="sch"/);

            // Case-study .link-rule drops utility text-ink (so hover shifts to --color-blue)
            // and isolates the arrow in an un-underlined inline-block span.
            const linkMatch = new RegExp(`<a href="${scene.href}"[^>]*>[\\s\\S]*?</a>`).exec(html);
            expect(linkMatch).not.toBeNull();
            const linkHtml = linkMatch?.[0] ?? "";
            expect(linkHtml).toContain("link-rule");
            expect(linkHtml).toContain("inline-block");
            expect(linkHtml).not.toMatch(/\btext-ink\b/);
            expect(linkHtml).toMatch(/<span[^>]*aria-hidden="true"[^>]*class="[^"]*inline-block[^"]*no-underline[^"]*"[^>]*>→<\/span>/);
        },
    );

    test("fallback schematics stay hidden until [data-swarm='fallback'] reveals them", () => {
        const globals = readFileSync(path.resolve(__dirname, "../../app/globals.css"), "utf8");
        expect(globals).toMatch(/\.flagship-fallback\s*\{[^}]*display:\s*none\s*;/);
        expect(globals).toMatch(/\[data-swarm="fallback"\]\s+\.flagship-fallback\s*\{[^}]*display:\s*flex\s*;/);
    });

    test("WebGL swarm desktop breakpoint stays aligned with CSS flagship desktop and mobile queries", () => {
        expect(WIDE_MIN_PX).toBe(1024);

        const globals = readFileSync(path.resolve(__dirname, "../../app/globals.css"), "utf8");
        const desktopQuery = new RegExp(
            `@media\\s*\\(min-width:\\s*${WIDE_MIN_PX}px\\)\\s*\\{[\\s\\S]*?\\.flagship-head[\\s\\S]*?\\.flagship-stage`,
        );
        expect(globals).toMatch(desktopQuery);

        const mobileQuery = new RegExp(
            `@media\\s*\\(max-width:\\s*${WIDE_MIN_PX - 1}px\\)\\s*\\{[\\s\\S]*?\\.flagship-sheet-head[\\s\\S]*?\\.flagship-stage-bay`,
        );
        expect(globals).toMatch(mobileQuery);

        const morphCss = readFileSync(path.resolve(__dirname, "../morph/morph.css"), "utf8");
        expect(morphCss).toMatch(new RegExp(`@media\\s*\\(max-width:\\s*${WIDE_MIN_PX - 1}px\\)`));
    });

    test("PathOrder marks only the four flagships with data-scene on <section>", () => {
        const chapters: Record<ChapterId, ReactNode> = {
            "8x": createElement("div", null, "8x"),
            downbeat: createElement("div", null, "downbeat"),
            "oss-scout": createElement("div", null, "oss-scout"),
            doomscroller: createElement("div", null, "doomscroller"),
            career: createElement("div", null, "career"),
            origins: createElement("div", null, "origins"),
            index: createElement("div", null, "index"),
        };
        const html = renderToStaticMarkup(
            createElement(RoleProvider, null, createElement(PathOrder, { chapters })),
        );
        const sections = sectionTags(html);

        expect(sections.map((s) => s.id)).toEqual(chaptersFor("explorer"));

        const flagshipSet: ReadonlySet<string> = new Set(FLAGSHIP_IDS);
        const nonFlagships = sections.filter((s) => !flagshipSet.has(s.id));
        expect(nonFlagships.map((s) => s.id).sort()).toEqual(["career", "index", "origins"]);
        for (const s of nonFlagships) expect(s.scene).toBeNull();

        const flagshipScenes = sections.filter((s) => s.scene !== null).map((s) => s.scene ?? "");
        expect(flagshipScenes).toEqual(chaptersFor("explorer").filter(isFlagship));
        expect(orderFromScenes(["hero", ...flagshipScenes, "close"])).toEqual([0, 2, 1, 3, 4, 5]);
    });

    test("every role's flagship data-scene order maps to its exact swarm shape sequence", () => {
        const expected: Record<Role, number[]> = {
            explorer: [0, 2, 1, 3, 4, 5],
            founder: [0, 1, 2, 4, 3, 5],
            recruiter: [0, 1, 2, 3, 4, 5],
            engineer: [0, 2, 1, 3, 4, 5],
        };
        for (const { id: role } of ROLES) {
            const scenes = ["hero", ...chaptersFor(role).filter(isFlagship), "close"];
            expect(orderFromScenes(scenes)).toEqual(expected[role]);
        }
    });

    test("Path no longer imports anything from components/three/ and mounts no canvas", () => {
        const source = readFileSync(path.resolve(__dirname, "Path.tsx"), "utf8");
        expect(source).not.toMatch(/components\/three/);

        const html = renderToStaticMarkup(createElement(RoleProvider, null, createElement(Path)));
        expect(html).not.toContain("<canvas");
        const flagged = sectionTags(html)
            .filter((s) => s.scene !== null)
            .map((s) => s.scene);
        expect(flagged).toEqual(["downbeat", "8x", "oss-scout", "doomscroller"]);
    });
});
