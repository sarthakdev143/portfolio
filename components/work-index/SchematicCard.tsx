import type { Project } from "@/lib/config";
import { KIND_LABEL } from "@/lib/schematic";
import ProjectSchematic from "@/components/ProjectSchematic";
import RegistrationMark from "@/components/print/RegistrationMark";
import { Caps } from "@/components/chapters/Framing";

// A project's schematic printed as a figure: its number and name in the head, the
// drawing, and the drawing's caption at the foot. The same card floats beside a row
// on desktop and unfolds inside it on phones.

export default function SchematicCard({
    project,
    no,
    draw,
    drawKey,
    titled = true,
}: {
    project: Project;
    /** The row's two-digit number. */
    no: string;
    /** Draw the schematic in (motion allowing). */
    draw: boolean;
    /** A new key draws it in again. */
    drawKey: number | string;
    /** Name the project in the head (the floating card, away from its row). */
    titled?: boolean;
}) {
    return (
        <div className="idx-card">
            <div className="idx-card-head">
                <span className="idx-card-label text-ink">
                    Fig. {no}
                    {titled && (
                        <>
                            <span className="t-slash" aria-hidden="true">/</span>
                            {project.title}
                        </>
                    )}
                </span>
                <span className="idx-card-label shrink-0">{KIND_LABEL[project.diagram.kind]}</span>
            </div>
            <div className="idx-card-body">
                <ProjectSchematic key={drawKey} diagram={project.diagram} draw={draw} />
            </div>
            <div className="idx-card-foot">
                <span className="idx-card-label text-ink">
                    <Caps text={project.diagram.caption} />
                </span>
                <RegistrationMark size={14} className="shrink-0 text-ink/60" />
            </div>
        </div>
    );
}
