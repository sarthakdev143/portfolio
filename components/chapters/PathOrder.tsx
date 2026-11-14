"use client";

import { Fragment, useEffect, useRef, type ReactNode } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { chaptersFor, isFlipped, type ChapterId } from "@/lib/roles";
import { useRole } from "@/components/role/RoleProvider";
import Seam from "@/components/print/Seam";

// The one island that knows the path's order. The chapters themselves are rendered on
// the server (Path), once; this sets them in the reader's order, each in its section,
// with a seam between. Keyed by chapter, so a new role moves the same sections (and
// whatever is live inside them, a printed scene among them) rather than rebuilding them.
// A flagship's section is marked `data-flip` when it sits on the mirrored side.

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
        gsap.registerPlugin(ScrollTrigger);
        const frame = requestAnimationFrame(() => ScrollTrigger.refresh());
        return () => cancelAnimationFrame(frame);
    }, [role]);

    return (
        <>
            {order.map((id, i) => (
                <Fragment key={id}>
                    {i > 0 && <Seam />}
                    <section
                        id={id}
                        data-chapter={id}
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
