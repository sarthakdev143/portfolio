"use client";

import { Fragment, type ReactNode } from "react";
import { chaptersFor, skillsModeFor, type ChapterId } from "@/lib/roles";
import { useRole } from "@/components/role/RoleProvider";
import Seam from "@/components/print/Seam";
import WorkIndex from "@/components/work-index/WorkIndex";
import Flagship, { isFlagship } from "./Flagship";
import Career from "./Career";
import Origins from "./Origins";
import Skills from "./Skills";

// The visitor's path through the work. Every role gets every chapter; only the order,
// the numbering and what opens by default change. With no role yet (the server render
// and the first client render) this is the explorer's order, with all text in the HTML.

export default function Path() {
    const { role } = useRole();
    const order = chaptersFor(role);
    // Consecutive flagships alternate sides, whatever sits between them.
    const flipped = new Map(order.filter(isFlagship).map((id, k) => [id as ChapterId, k % 2 === 1]));

    return (
        <>
            {order.map((id, i) => {
                const no = String(i + 1).padStart(2, "0");
                return (
                    <Fragment key={id}>
                        {i > 0 && <Seam />}
                        <section id={id} data-chapter={id} aria-labelledby={`${id}-title`}>
                            {chapter(id, no, flipped.get(id) ?? false, role === "engineer")}
                        </section>
                    </Fragment>
                );
            })}
            <Seam />
            <Skills mode={skillsModeFor(role)} />
        </>
    );
}

function chapter(id: ChapterId, no: string, flip: boolean, howItWorksOpen: boolean): ReactNode {
    if (isFlagship(id)) return <Flagship id={id} no={no} flip={flip} howItWorksOpen={howItWorksOpen} />;
    if (id === "career") return <Career no={no} />;
    if (id === "origins") return <Origins no={no} />;
    return <WorkIndex no={no} />;
}
