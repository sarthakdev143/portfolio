import type { ReactNode } from "react";
import type { ChapterId } from "@/lib/roles";
import Seam from "@/components/print/Seam";
import WorkIndex from "@/components/work-index/WorkIndex";
import Flagship from "./Flagship";
import Career from "./Career";
import Origins from "./Origins";
import PathOrder from "./PathOrder";
import Skills from "./Skills";

// The visitor's path through the work. Every role gets every chapter; the order, the
// numbering, the framing (lib/copy CHAPTER_COPY) and what opens by default change.
//
// Each chapter is rendered here, on the server, once, for every role: the record itself
// prints the same for everyone, and the few things that change with the role are small
// client islands inside it (RoleCopy, RoleFoot, HowItWorks). PathOrder, the one island
// that knows the order, sets them in the reader's. With no role yet (the server render
// and the first client render) that is the explorer's path, with all text in the HTML.

export default function Path() {
    const chapters: Record<ChapterId, ReactNode> = {
        "8x": <Flagship id="8x" />,
        downbeat: <Flagship id="downbeat" />,
        "oss-scout": <Flagship id="oss-scout" />,
        doomscroller: <Flagship id="doomscroller" />,
        career: <Career />,
        origins: <Origins />,
        index: <WorkIndex />,
    };
    return (
        <>
            <PathOrder chapters={chapters} />
            <Seam />
            <Skills />
        </>
    );
}
