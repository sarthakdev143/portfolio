"use client";

import { Fragment, useEffect, useRef, type ReactNode } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { chaptersFor, skillsModeFor, type ChapterId, type Role } from "@/lib/roles";
import { useRole } from "@/components/role/RoleProvider";
import Seam from "@/components/print/Seam";
import WorkIndex from "@/components/work-index/WorkIndex";
import DoomscrollerPlate from "@/components/three/scenes/DoomscrollerPlate";
import DownbeatPlate from "@/components/three/scenes/DownbeatPlate";
import InboxPlate from "@/components/three/scenes/InboxPlate";
import OssScoutPlate from "@/components/three/scenes/OssScoutPlate";
import Flagship, { isFlagship, type FlagshipId } from "./Flagship";
import Career from "./Career";
import Origins from "./Origins";
import Skills from "./Skills";

// The visitor's path through the work. Every role gets every chapter; the order, the
// numbering, the framing (lib/copy CHAPTER_COPY) and what opens by default change. With
// no role yet (the server render and the first client render) this is the explorer's
// path, with all text in the HTML.

export default function Path() {
    const { role } = useRole();
    const order = chaptersFor(role);
    const as: Role = role ?? "explorer";
    // Consecutive flagships alternate sides, whatever sits between them.
    const flipped = new Map(order.filter(isFlagship).map((id, k) => [id as ChapterId, k % 2 === 1]));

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
            {order.map((id, i) => {
                const no = String(i + 1).padStart(2, "0");
                return (
                    <Fragment key={id}>
                        {i > 0 && <Seam />}
                        <section id={id} data-chapter={id} aria-labelledby={`${id}-title`}>
                            {chapter(id, no, as, flipped.get(id) ?? false)}
                        </section>
                    </Fragment>
                );
            })}
            <Seam />
            <Skills mode={skillsModeFor(role)} />
        </>
    );
}

/** Each flagship's printed-3D plate. A new flagship id fails to compile here until it
 *  has one, rather than quietly borrowing another chapter's scene. */
function sceneFor(id: FlagshipId): ReactNode {
    switch (id) {
        case "8x":
            return <InboxPlate />;
        case "downbeat":
            return <DownbeatPlate />;
        case "oss-scout":
            return <OssScoutPlate />;
        case "doomscroller":
            return <DoomscrollerPlate />;
        default: {
            const unhandled: never = id;
            throw new Error(`No plate for flagship "${String(unhandled)}"`);
        }
    }
}

function chapter(id: ChapterId, no: string, role: Role, flip: boolean): ReactNode {
    if (isFlagship(id)) {
        return (
            <Flagship
                id={id}
                no={no}
                role={role}
                flip={flip}
                howItWorksOpen={role === "engineer"}
                scene={sceneFor(id)}
            />
        );
    }
    if (id === "career") return <Career no={no} role={role} />;
    if (id === "origins") return <Origins no={no} role={role} />;
    if (id === "index") return <WorkIndex no={no} role={role} />;
    const unhandled: never = id;
    throw new Error(`No chapter for "${String(unhandled)}"`);
}
