import type { CSSProperties } from "react";
import { cn } from "@/lib/utils";
import {
    CHROME,
    TYPE,
    circlePath,
    describe,
    layoutDiagram,
    roundedRect,
    type BoxMark,
    type Diagram,
    type Mark,
} from "@/lib/schematic";

export type { Diagram } from "@/lib/schematic";

// A project's architecture as a print-shop line drawing: ink key lines, with blue and
// orange plates printed a few px off register under the parts that matter. The layout
// is lib/schematic's; this only draws it.
//
// With `draw`, every stroke draws itself (stroke-dashoffset over pathLength 1) in the
// order the data flows, and the words ink in behind their boxes. The timing is CSS
// (app/globals.css, "Schematics"), and only where motion is allowed: with reduced
// motion the drawing is simply there. Remount it (a new `key`) to draw it again.

const PLATE = 3;
const RADIUS = 5;

type Vars = CSSProperties & { "--at"?: number; "--dur"?: number };
const timing = (at: number, dur?: number): Vars => (dur === undefined ? { "--at": at } : { "--at": at, "--dur": dur });

function BoxText({ m }: { m: BoxMark }) {
    if (m.align === "split") {
        const y = m.y + m.h / 2 + 4;
        return (
            <g className="sch-fade" style={timing(m.at + m.dur * 0.55)}>
                <text x={m.x + 10} y={y} className="sch-text sch-label">
                    {m.lines[0]}
                </text>
                {m.sub && (
                    <text x={m.x + m.w - 10} y={y} textAnchor="end" className="sch-text sch-sub">
                        {m.sub}
                    </text>
                )}
            </g>
        );
    }
    const block = m.lines.length * TYPE.labelLine + (m.sub ? TYPE.subLine : 0);
    const face = m.chrome ? CHROME : 0; // centred in the box's face, under any title bar
    const top = m.y + face + (m.h - face - block) / 2;
    const cx = m.x + m.w / 2;
    return (
        <g className="sch-fade" style={timing(m.at + m.dur * 0.55)}>
            {m.lines.map((line, i) => (
                <text key={i} x={cx} y={top + 10 + i * TYPE.labelLine} textAnchor="middle" className="sch-text sch-label">
                    {line}
                </text>
            ))}
            {m.sub && (
                <text x={cx} y={top + m.lines.length * TYPE.labelLine + 9.5} textAnchor="middle" className="sch-text sch-sub">
                    {m.sub}
                </text>
            )}
        </g>
    );
}

function Draw({ m }: { m: Mark }) {
    switch (m.kind) {
        case "box": {
            const r = m.round ? m.h / 2 : RADIUS;
            return (
                <g>
                    {m.plate && (
                        <path
                            d={roundedRect(m.x + PLATE, m.y + PLATE, m.w, m.h, r)}
                            className="sch-plate sch-fade"
                            data-ink={m.plate}
                            style={timing(m.at + m.dur * 0.7)}
                        />
                    )}
                    <path d={roundedRect(m.x, m.y, m.w, m.h, r)} pathLength={1} className="sch-stroke sch-box" style={timing(m.at, m.dur)} />
                    {m.chrome && (
                        <>
                            <path
                                d={`M${m.x} ${m.y + CHROME} H${m.x + m.w}`}
                                pathLength={1}
                                className="sch-stroke sch-wire"
                                style={timing(m.at + m.dur * 0.6, 1)}
                            />
                            <g className="sch-fade" style={timing(m.at + m.dur * 0.8)}>
                                {[9, 16, 23].map((dx) => (
                                    <path key={dx} d={circlePath(m.x + dx, m.y + CHROME / 2, 2)} className="sch-head" />
                                ))}
                            </g>
                        </>
                    )}
                    <BoxText m={m} />
                </g>
            );
        }
        case "wire":
            return (
                <g data-ink={m.tone}>
                    <path d={m.d} pathLength={1} className="sch-stroke sch-wire" style={timing(m.at, m.dur)} />
                    {m.head && (
                        <path
                            d="M-6.5 -3.6 L0 0 L-6.5 3.6 Z"
                            transform={`translate(${m.head.x} ${m.head.y}) rotate(${m.head.angle})`}
                            className="sch-head sch-fade"
                            style={timing(m.at + m.dur)}
                        />
                    )}
                </g>
            );
        case "text":
            return (
                <text
                    x={m.x}
                    y={m.y}
                    textAnchor={m.anchor}
                    className={cn("sch-fade", m.variant === "serif" ? "sch-serif" : `sch-text sch-${m.variant}`)}
                    style={timing(m.at)}
                >
                    {m.text}
                </text>
            );
        case "frame":
            return (
                <g>
                    <path d={roundedRect(m.x, m.y, m.w, m.h, 9)} pathLength={1} className="sch-stroke sch-frame" style={timing(m.at, m.dur)} />
                    <text x={m.x + 9} y={m.y + 12.5} className="sch-text sch-frame-label sch-fade" style={timing(m.at + 1)}>
                        {m.label.toUpperCase()}
                    </text>
                </g>
            );
        case "lock": {
            const { cx, cy } = m;
            return (
                <g>
                    <path d={circlePath(cx, cy, 15)} className="sch-dot sch-fade" data-ink="sheet" style={timing(m.at)} />
                    <path d={circlePath(cx, cy, 15)} pathLength={1} className="sch-stroke" style={timing(m.at, m.dur)} />
                    <path
                        d={roundedRect(cx - 6 + PLATE / 2, cy - 1.5 + PLATE / 2, 12, 9, 1.5)}
                        className="sch-plate sch-fade"
                        data-ink="orange"
                        style={timing(m.at + m.dur)}
                    />
                    <path d={roundedRect(cx - 6, cy - 1.5, 12, 9, 1.5)} pathLength={1} className="sch-stroke sch-box" style={timing(m.at + 0.6, 1)} />
                    <path
                        d={`M${cx - 3.6} ${cy - 1.5} V${cy - 4.5} a3.6 3.6 0 0 1 7.2 0 V${cy - 1.5}`}
                        pathLength={1}
                        className="sch-stroke"
                        style={timing(m.at + 1, 1)}
                    />
                </g>
            );
        }
        default: {
            const unhandled: never = m;
            throw new Error(`Unknown schematic mark ${JSON.stringify(unhandled)}`);
        }
    }
}

export default function ProjectSchematic({
    diagram,
    draw = false,
    className,
}: {
    diagram: Diagram;
    /** Draw it in, stroke by stroke (motion allowing). Off, it's printed whole. */
    draw?: boolean;
    className?: string;
}) {
    const { w, h, marks } = layoutDiagram(diagram);
    return (
        <svg
            viewBox={`0 0 ${w} ${h}`}
            role="img"
            aria-label={describe(diagram)}
            className={cn("sch", className)}
            data-draw={draw ? "" : undefined}
        >
            {marks.map((m, i) => (
                <Draw key={i} m={m} />
            ))}
        </svg>
    );
}
