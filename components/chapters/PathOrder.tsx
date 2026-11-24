"use client";

import { Fragment, useEffect, useRef, type ReactNode } from "react";
import { chaptersFor, isFlagship, isFlipped, type ChapterId } from "@/lib/roles";
import { useRole } from "@/components/role/RoleProvider";
import Seam from "@/components/print/Seam";
import { remeasureSoon } from "./HowItWorks";
import { endLazyLayout, isLazyLayout } from "./lazyLayout";

// The one island that knows the path's order. The chapters themselves are rendered on
// the server (Path), once; this sets them in the reader's order, each in its section,
// with a seam between. Keyed by chapter, so a new role moves the same sections rather
// than rebuilding them. Flagship sections carry `data-scene` so the swarm behind the
// page reads their order directly from the DOM.

export default function PathOrder({ chapters }: { chapters: Record<ChapterId, ReactNode> }) {
    const { role } = useRole();
    const order = chaptersFor(role);

    // A new role re-orders the chapters (from the switcher, the check-in, or a returning
    // visitor's stored role), so every scroll trigger and pin measured against the old
    // layout is stale. Re-measure once the new layout has been laid out: the frame after
    // the commit. (The switcher holds the reader's place before this; see RoleSwitch.)
    const mounted = useRef(false);
    useEffect(() => {
        if (!mounted.current) {
            mounted.current = true; // the first layout is measured when the triggers are made
            return;
        }
        remeasureSoon();
    }, [role]);

    // On a first view the chapters below the cover hold an estimated height until they
    // first come near (globals.css, "Lazy layout"); when a real one arrives, everything
    // below moves, so the scroll triggers re-measure. (Any other change in a section's
    // height, a panel opening, say, asks for the same, once per frame.)
    useEffect(() => {
        const heights = new WeakMap<Element, number>();
        const ro = new ResizeObserver((entries) => {
            let moved = false;
            for (const e of entries) {
                const h = e.borderBoxSize?.[0]?.blockSize ?? e.contentRect.height;
                const was = heights.get(e.target);
                heights.set(e.target, h);
                if (was !== undefined && Math.abs(was - h) > 1) moved = true;
            }
            if (moved) remeasureSoon();
        });
        document.querySelectorAll("[data-chapter], #skills, #contact").forEach((el) => ro.observe(el));
        return () => ro.disconnect();
    }, []);

    // An in-page jump (the header's links, the terminal's) can land past chapters never
    // laid out, whose real heights would then arrive above the reader as they scroll back.
    // So the first jump lays the whole page out, before the browser scrolls to its target.
    useEffect(() => {
        if (!isLazyLayout()) return;
        const onClick = (e: MouseEvent) => {
            if (e.target instanceof Element && e.target.closest('a[href^="#"]')) {
                endLazyLayout();
                document.removeEventListener("click", onClick, true);
            }
        };
        document.addEventListener("click", onClick, true);
        return () => document.removeEventListener("click", onClick, true);
    }, []);

    return (
        <>
            {order.map((id, i) => (
                <Fragment key={id}>
                    {i > 0 && <Seam />}
                    <section
                        id={id}
                        data-chapter={id}
                        data-scene={isFlagship(id) ? id : undefined}
                        data-flip={isFlipped(role, id) ? "" : undefined}
                        aria-labelledby={`${id}-title`}
                    >
                        {chapters[id]}
                    </section>
                </Fragment>
            ))}
        </>
    );
}
