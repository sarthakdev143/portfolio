import type { ReactNode } from "react";
import type { ChapterId, FlagshipId } from "@/lib/roles";
import Seam from "@/components/print/Seam";
import WorkIndex from "@/components/work-index/WorkIndex";
import DoomscrollerPlate from "@/components/three/scenes/DoomscrollerPlate";
import DownbeatPlate from "@/components/three/scenes/DownbeatPlate";
import InboxPlate from "@/components/three/scenes/InboxPlate";
import OssScoutPlate from "@/components/three/scenes/OssScoutPlate";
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

/** Each flagship's printed-3D plate. A new flagship id fails to compile here until it
 *  has one, rather than quietly borrowing another chapter's scene. */
const SCENES: Record<FlagshipId, ReactNode> = {
    "8x": <InboxPlate />,
    downbeat: <DownbeatPlate />,
    "oss-scout": <OssScoutPlate />,
    doomscroller: <DoomscrollerPlate />,
};

export default function Path() {
    const chapters: Record<ChapterId, ReactNode> = {
        "8x": <Flagship id="8x" scene={SCENES["8x"]} />,
        downbeat: <Flagship id="downbeat" scene={SCENES.downbeat} />,
        "oss-scout": <Flagship id="oss-scout" scene={SCENES["oss-scout"]} />,
        doomscroller: <Flagship id="doomscroller" scene={SCENES.doomscroller} />,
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
