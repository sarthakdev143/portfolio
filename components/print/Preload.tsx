import { cn } from "@/lib/utils";

// The press lining up: a registration mark draws itself in while its blue and orange
// plates slide into register under the ink, then it lifts away. About 600 ms, CSS
// only (globals.css, "Preload"), so it plays from the first paint with no script.
// Not a progress bar: it doesn't count anything, it just sets the scene.
//
// Under reduced motion it isn't shown at all.

const C = 32; // centre of the 64-unit box
const R = 15; // ring radius

export default function Preload({ className }: { className?: string }) {
    return (
        <div aria-hidden="true" className={cn("preload", className)}>
            <svg viewBox="0 0 64 64" fill="none" className="preload-mark">
                {/* The colour plates print first and register under the key. */}
                <circle className="preload-plate preload-plate-orange" cx={C} cy={C} r={R} />
                <circle className="preload-plate preload-plate-blue" cx={C} cy={C} r={R} />
                {/* The key (ink) plate: ring from twelve o'clock, then the crosshair out from the centre. */}
                <circle
                    className="preload-draw preload-ring"
                    cx={C}
                    cy={C}
                    r={R}
                    pathLength={1}
                    transform={`rotate(-90 ${C} ${C})`}
                />
                <path className="preload-draw preload-arm" d={`M${C} ${C}V2`} pathLength={1} />
                <path className="preload-draw preload-arm" d={`M${C} ${C}H62`} pathLength={1} />
                <path className="preload-draw preload-arm" d={`M${C} ${C}V62`} pathLength={1} />
                <path className="preload-draw preload-arm" d={`M${C} ${C}H2`} pathLength={1} />
                <circle className="preload-dot" cx={C} cy={C} r={5.5} />
            </svg>
        </div>
    );
}
