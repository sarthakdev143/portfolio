import RegistrationMark from "./RegistrationMark";

// Where one chapter's sheet meets the next: crop marks at both trim edges, a
// registration target in the middle and a printer's colour bar. Decorative only.

const INKS = ["bg-ink", "bg-blue", "bg-orange", "bg-muted"] as const;

function Crop({ side }: { side: "left" | "right" }) {
    const edge = side === "left" ? "left-0" : "right-0";
    const out = side === "left" ? "right-[calc(100%+6px)]" : "left-[calc(100%+6px)]";
    return (
        <>
            {/* The trim edge, broken where the sheets meet. */}
            <span className={`absolute ${edge} top-0 h-[34%] w-px bg-ink/45`} />
            <span className={`absolute ${edge} bottom-0 h-[34%] w-px bg-ink/45`} />
            {/* The seam itself, running out into the gutter. */}
            <span className={`absolute ${out} top-1/2 h-px w-[min(28px,calc(var(--gutter)-10px))] bg-ink/45`} />
        </>
    );
}

export default function Seam() {
    return (
        <div aria-hidden="true" data-seam="">
            <div className="wrap">
                <div className="relative flex h-12 items-center justify-center text-ink/55">
                    <Crop side="left" />
                    <RegistrationMark size={16} />
                    <div className="absolute right-5 top-1/2 hidden -translate-y-1/2 gap-[3px] sm:flex">
                        {INKS.map((c) => (
                            <span key={c} className={`h-2 w-2 ${c} opacity-80`} />
                        ))}
                    </div>
                    <Crop side="right" />
                </div>
            </div>
        </div>
    );
}
