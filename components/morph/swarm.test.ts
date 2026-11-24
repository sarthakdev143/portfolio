import { describe, expect, test } from "vitest";
import { orderFromScenes, sceneForBounds } from "./stage";
import { startSwarm, type SceneRoot, type SceneSection, type ScrollTriggerLike, type SwarmStage } from "./swarm";

// The swarm reads the page: the scene sections, their order, and where the
// hand-overs fall. Vitest runs in node, with no DOM, so these run against a
// stand-in page — the same pattern as components/checkin/scrollLock.test.ts.

/** A stand-in page: where the reader is, and what the page holds. */
type Page = {
    /** Where the reader is, in the document's coordinates. */
    scroll: number;
    /** The scene sections, in the page's order: the scene, and its bottom edge in
     *  the document's coordinates. */
    sections: { scene: string; bottom: number }[];
    /** How many times the page was asked for its sections. */
    calls: number;
    /** The selectors the page was asked with. */
    selectors: string[];
};

/** A stand-in page whose sections are where they say they are. */
function fakePage(sections: { scene: string; bottom: number }[]): Page {
    return { scroll: 0, sections, calls: 0, selectors: [] };
}

/** The sections of a stand-in page, as the swarm reads them. */
function sectionsOf(page: Page): ArrayLike<SceneSection> {
    return page.sections.map((section) => ({
        getAttribute: (name: string) => (name === "data-scene" ? section.scene : null),
        // The DOM's own reading: where the section is *now*, in the viewport's
        // coordinates. The document's bottom edge does not move with the scroll.
        getBoundingClientRect: () => ({ bottom: section.bottom - page.scroll }),
    }));
}

/** The stand-in page, as the root the swarm reads through. */
function rootOf(page: Page): SceneRoot {
    return {
        querySelectorAll: (selector: string) => {
            page.calls += 1;
            page.selectors.push(selector);
            return sectionsOf(page);
        },
    };
}

/** A stand-in stage: what it was told, in order. */
function fakeStage(): SwarmStage & { orders: number[][]; targets: number[]; snaps: number[] } {
    const stage = {
        orders: [] as number[][],
        targets: [] as number[],
        snaps: [] as number[],
        setSceneOrder(order: number[]) {
            stage.orders.push(order);
        },
        setTarget(p: number) {
            stage.targets.push(p);
        },
        snapTo(p: number) {
            stage.snaps.push(p);
        },
    };
    return stage;
}

/** A stand-in ScrollTrigger: what was added, and what was taken off. */
function fakeTrigger(): ScrollTriggerLike & { added: { type: string; fn: () => void }[]; removed: { type: string; fn: () => void }[] } {
    const trigger = {
        added: [] as { type: string; fn: () => void }[],
        removed: [] as { type: string; fn: () => void }[],
        addEventListener(type: string, fn: () => void) {
            trigger.added.push({ type, fn });
        },
        removeEventListener(type: string, fn: () => void) {
            trigger.removed.push({ type, fn });
        },
    };
    return trigger;
}

describe("startSwarm", () => {
    test("it asks the page for the scene sections", () => {
        const page = fakePage([{ scene: "hero", bottom: 100 }]);
        startSwarm({
            root: rootOf(page),
            stage: fakeStage(),
            scrollTrigger: fakeTrigger(),
            scrollY: () => page.scroll,
            viewport: () => 800,
            orderOf: orderFromScenes,
            placeOf: sceneForBounds,
        });
        expect(page.selectors).toEqual(["section[data-scene]"]);
    });

    test("the hand-overs are measured in the document's coordinates", () => {
        // The reader's place is window.scrollY: the document's own coordinates.
        // The section's bottom edge has to be in the same space, or the swarm
        // hands over one header's height early — the root sits below the sticky
        // header, and offsetTop is measured against the root.
        const page = fakePage([
            { scene: "hero", bottom: 1400 },
            { scene: "downbeat", bottom: 2600 },
        ]);
        page.scroll = 1000;
        const seen: { bounds: number[]; y: number; vh: number }[] = [];
        startSwarm({
            root: rootOf(page),
            stage: fakeStage(),
            scrollTrigger: fakeTrigger(),
            scrollY: () => page.scroll,
            viewport: () => 900,
            orderOf: orderFromScenes,
            placeOf: (bounds, y, vh) => {
                seen.push({ bounds: [...bounds], y, vh });
                return sceneForBounds(bounds, y, vh);
            },
        });
        // The section's bottom edge is 1400 down the document, though it is only
        // 400 down the viewport from where the reader is.
        expect(seen[0]?.bounds).toEqual([1400]);
        expect(seen[0]?.y).toBe(1000);
        expect(seen[0]?.vh).toBe(900);
    });

    test("the last section has no hand-over after it", () => {
        const page = fakePage([
            { scene: "hero", bottom: 1400 },
            { scene: "downbeat", bottom: 2600 },
            { scene: "close", bottom: 4000 },
        ]);
        const seen: number[][] = [];
        startSwarm({
            root: rootOf(page),
            stage: fakeStage(),
            scrollTrigger: fakeTrigger(),
            scrollY: () => page.scroll,
            viewport: () => 900,
            orderOf: orderFromScenes,
            placeOf: (bounds, y, vh) => {
                seen.push([...bounds]);
                return sceneForBounds(bounds, y, vh);
            },
        });
        expect(seen[0]).toEqual([1400, 2600]);
    });

    test("it reads the sections again every time the page refreshes", () => {
        // The role re-orders the chapters, so the order read at mount goes
        // stale: the swarm has to read the page again, every time.
        const page = fakePage([
            { scene: "hero", bottom: 1400 },
            { scene: "downbeat", bottom: 2600 },
        ]);
        const stage = fakeStage();
        const trigger = fakeTrigger();
        startSwarm({
            root: rootOf(page),
            stage,
            scrollTrigger: trigger,
            scrollY: () => page.scroll,
            viewport: () => 900,
            orderOf: orderFromScenes,
            placeOf: sceneForBounds,
        });
        expect(stage.orders).toEqual([[0, 2]]);
        const refresh = trigger.added.find((entry) => entry.type === "refresh");
        expect(refresh).toBeDefined();
        // The role re-orders the chapters under the reader.
        page.sections.reverse();
        refresh?.fn();
        expect(stage.orders).toEqual([[0, 2], [2, 0]]);
        expect(page.calls).toBe(2);
    });

    test("it takes the refresh listener off with the same function it added", () => {
        // ScrollTrigger's refresh listener is global: gsap keeps it in a
        // module-level array and a context does not track it, so the cleanup has
        // to take it off by hand — and with the very function it added.
        const trigger = fakeTrigger();
        const swarm = startSwarm({
            root: rootOf(fakePage([{ scene: "hero", bottom: 1400 }])),
            stage: fakeStage(),
            scrollTrigger: trigger,
            scrollY: () => 0,
            viewport: () => 900,
            orderOf: orderFromScenes,
            placeOf: sceneForBounds,
        });
        expect(trigger.added).toHaveLength(1);
        expect(trigger.added[0]?.type).toBe("refresh");
        expect(trigger.removed).toHaveLength(0);
        swarm.dispose();
        expect(trigger.removed).toHaveLength(1);
        expect(trigger.removed[0]?.type).toBe("refresh");
        expect(trigger.removed[0]?.fn).toBe(trigger.added[0]?.fn);
    });

    test("the stage is told the order the page holds", () => {
        const stage = fakeStage();
        startSwarm({
            root: rootOf(fakePage([
                { scene: "hero", bottom: 1400 },
                { scene: "downbeat", bottom: 2600 },
            ])),
            stage,
            scrollTrigger: fakeTrigger(),
            scrollY: () => 0,
            viewport: () => 900,
            orderOf: orderFromScenes,
            placeOf: sceneForBounds,
        });
        expect(stage.orders).toEqual([[0, 2]]);
    });

    test("the hand-over runs around the section's bottom edge in the document", () => {
        // The section's bottom edge is 1400 down the document. The hand-over is
        // a window around it: from 1.25 viewports before it to 0.3 viewports
        // after it. Before the window the swarm holds the first shape; after
        // it, the second.
        const page = fakePage([
            { scene: "hero", bottom: 1400 },
            { scene: "downbeat", bottom: 2600 },
        ]);
        const swarm = startSwarm({
            root: rootOf(page),
            stage: fakeStage(),
            scrollTrigger: fakeTrigger(),
            scrollY: () => page.scroll,
            viewport: () => 900,
            orderOf: orderFromScenes,
            placeOf: sceneForBounds,
        });
        page.scroll = 1400 - 1.25 * 900 - 10;
        expect(swarm.place()).toBe(0);
        page.scroll = 1400 + 0.3 * 900 + 10;
        expect(swarm.place()).toBe(1);
    });
});
