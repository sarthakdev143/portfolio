// A fixed sheet of paper fibre over everything, multiplied in like real stock.
// Pure CSS and an inline SVG noise tile: no JS, no network request, no layout cost.

const NOISE =
    "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='160' height='160'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='.8' numOctaves='2' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E\")";

export default function Grain() {
    return (
        <div
            aria-hidden="true"
            className="pointer-events-none fixed inset-0 z-[60] opacity-[0.18] mix-blend-multiply"
            style={{ backgroundImage: NOISE, backgroundSize: "160px 160px" }}
        />
    );
}
