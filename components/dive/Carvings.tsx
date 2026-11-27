"use client";
// components/dive/Carvings.tsx
// Facts carved into the stone: faint until the visitor's light passes over them. Each
// brightens with nearness to the pointer (the ocean's own torch follows the same
// pointer), and a dark wash gathers behind it so it reads on bright water. On touch
// screens they're simply readable.
import { useRef } from "react";

const SPOTS = [
    { x: 8, y: 10 },
    { x: 44, y: 26 },
    { x: 14, y: 46 },
    { x: 52, y: 64 },
    { x: 20, y: 84 },
];

export default function Carvings({ lines }: { lines: readonly string[] }) {
    const ref = useRef<HTMLDivElement>(null);
    const move = (e: React.PointerEvent) => {
        const el = ref.current;
        if (!el || e.pointerType !== "mouse") return;
        const items = [...el.querySelectorAll<HTMLElement>(".dv-carving")];
        // Measure every carving first, then write: no style recalculation between reads.
        const lit = items.map((s) => {
            const r = s.getBoundingClientRect();
            const d = Math.hypot(e.clientX - (r.left + r.width / 2), e.clientY - (r.top + r.height / 2));
            return Math.max(0, 1 - d / 240).toFixed(3);
        });
        items.forEach((s, i) => s.style.setProperty("--lit", lit[i]));
    };
    const leave = () => {
        for (const s of ref.current?.querySelectorAll<HTMLElement>(".dv-carving") ?? []) s.style.setProperty("--lit", "0");
    };
    return (
        <div ref={ref} className="dv-carvings" onPointerMove={move} onPointerLeave={leave}>
            <p className="dv-hint" aria-hidden="true">
                Shine your light on the stone
            </p>
            <ul>
                {lines.map((t, i) => (
                    <li key={t} className="dv-carving" style={{ left: `${SPOTS[i % SPOTS.length].x}%`, top: `${SPOTS[i % SPOTS.length].y}%` }}>
                        {t}
                    </li>
                ))}
            </ul>
        </div>
    );
}
