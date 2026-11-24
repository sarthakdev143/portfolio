// components/morph/swarm.ts
// The swarm's half of the page: which sections hold the scenes, where the
// hand-overs fall, and what the reader is looking at right now.
//
// It is its own module because it is the half that can be tested without a
// browser: the component hands over the root and the collaborators, and this
// module does the reading. The DOM is read here, and read again every time it
// measures — a list captured at mount goes stale the moment a role re-orders
// the chapters, and the swarm would show the chapter that *was* under the
// viewport.
//
// The measurements are in the document's own coordinates. The reader's place
// is `window.scrollY`, which is document-relative, so a section's bottom edge
// has to be document-relative too: `offsetTop` is measured against the
// offsetParent (the root), and the two spaces do not agree — the root sits
// below the sticky header, so an offset bound hands over one header's height
// early.

/** A section of the page, as the swarm reads it. */
export type SceneSection = {
    /** The section's attributes: `data-scene` names the shape it holds. */
    getAttribute(name: string): string | null;
    /** Where the section is now, in the viewport's coordinates. */
    getBoundingClientRect(): { readonly bottom: number };
};

/**
 * The root the swarm reads the page through: the scene sections, in the page's order.
 *
 * `ArrayLike` rather than `Iterable`, because that is what the DOM's
 * `querySelectorAll` gives — so the component hands its own root over without
 * a cast.
 */
export type SceneRoot = {
    querySelectorAll(selector: string): ArrayLike<SceneSection>;
};

/** The stage the swarm drives: the shape at each place, and the place itself. */
export type SwarmStage = {
    /** The shape index at each place of the sequence, in the page's order. */
    setSceneOrder(order: number[]): void;
    /** Where the swarm should be: 0 is the first shape, 1 the next, and so on. */
    setTarget(p: number): void;
    /** Go to a place at once, instead of easing towards it. */
    snapTo(p: number): void;
};

/**
 * ScrollTrigger's global events. They are not tracked by a gsap context, so
 * the swarm takes its own listener off again when it is done with it.
 */
export type ScrollTriggerLike = {
    addEventListener(type: string, listener: () => void): void;
    removeEventListener(type: string, listener: () => void): void;
};

/** Everything the swarm needs from the page around it. */
export type SwarmDeps = {
    /** The root the swarm reads the scenes through. */
    root: SceneRoot;
    /** The stage the swarm drives. */
    stage: SwarmStage;
    /** ScrollTrigger, for the refresh event. */
    scrollTrigger: ScrollTriggerLike;
    /** Where the reader is, in the document's coordinates. */
    scrollY: () => number;
    /** The viewport's height, in pixels. */
    viewport: () => number;
    /** The scene names, in the page's order, as the shape indices. */
    orderOf: (names: readonly string[]) => number[];
    /** The hand-overs and the reader's place, as a place in the sequence. */
    placeOf: (bounds: number[], y: number, vh: number) => number;
};

/** What the swarm hands back: where it is, and how to let go. */
export type Swarm = {
    /** Where the swarm is in the sequence, for the reader's place now. */
    place(): number;
    /** Let go: the refresh listener comes off. */
    dispose(): void;
};

/**
 * The sections that name a scene.
 *
 * The scenes are the *sections*: `data-scene` on a section names the shape it
 * holds. The riso plates carry the same attribute for their own state
 * (components/three/SceneCanvas.tsx writes "idle" on them), so the query asks
 * for sections and leaves their states alone.
 */
export const SCENE_SECTIONS = "section[data-scene]";

/**
 * Starts the swarm on a page.
 *
 * It measures the page once, listens for ScrollTrigger's refresh (the page's
 * layout changed: the order changed, or the sections moved), and hands back
 * the place the reader is at and the way to stop.
 */
export function startSwarm(deps: SwarmDeps): Swarm {
    /** The hand-overs: each section's bottom edge, in the document's coordinates. */
    let bounds: number[] = [];
    /** The order the last measure found, so a change can be seen. */
    let order: number[] = [];

    // The live DOM, every time: the scene sections are re-ordered for the
    // reader's role, so an array captured at mount goes stale — the bounds
    // would be built in the old order and the swarm would show the chapter
    // that *was* under the viewport.
    const measure = (): void => {
        const sections = Array.from(deps.root.querySelectorAll(SCENE_SECTIONS));
        const names = sections.map((s) => s.getAttribute("data-scene") ?? "");
        // The order and the bounds are recomputed together, never one without
        // the other: the position in the sequence means nothing without the
        // shape that sits at it.
        const next = deps.orderOf(names);
        const y = deps.scrollY();
        // The section's bottom edge, in the document's own coordinates: the
        // reader's place is document-relative, so this has to be too.
        bounds = sections.slice(0, -1).map((s) => s.getBoundingClientRect().bottom + y);
        const changed = next.length !== order.length || next.some((v, i) => v !== order[i]);
        order = next;
        deps.stage.setSceneOrder(next);
        // The order changed under the reader: hold their place in the new
        // sequence rather than flying through the old one.
        if (changed) deps.stage.snapTo(deps.placeOf(bounds, y, deps.viewport()));
    };

    measure();
    // ScrollTrigger's refresh listener is global: gsap keeps it in a
    // module-level array and a context does not track it, so the cleanup
    // takes it off by hand. Left on, it holds a closure over a disposed
    // stage, and React's StrictMode mounts twice.
    deps.scrollTrigger.addEventListener("refresh", measure);

    return {
        place: () => deps.placeOf(bounds, deps.scrollY(), deps.viewport()),
        dispose: () => deps.scrollTrigger.removeEventListener("refresh", measure),
    };
}
