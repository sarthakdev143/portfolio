"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import useReducedMotion from "@/components/print/useReducedMotion";
import { FACE_ART, faceCrop, faceSrc, typedState, type HostFace, type TypedState } from "./model";

type Props = {
    text: string;
    face: HostFace;
    onDone?: () => void;
    /** Which side the host stands on; the tail leans that way. */
    side?: "left" | "right";
    /** How far in from that side the tail sits (px, or any CSS length), so a layout can
     *  land its tip over the host's head. */
    tailInset?: number | string;
    /** False holds the line unsaid (its box already its full size) until a layout says go,
     *  e.g. once the bubble scrolls into view. */
    play?: boolean;
    /** "lazy" for a bubble far down the page (the ending's): its faces load as it comes
     *  near, rather than being preloaded with the page's first resources. */
    facesLoading?: "eager" | "lazy";
    className?: string;
};

const MS_PER_CHAR = 22;
const MOUTH_EVERY = 3; // characters between talking/rest face swaps
const CHIP = 52; // face chip, border included
const CHIP_INNER = CHIP - 4;

// The tail: a wedge leaning toward the host, in the bubble's own ink, with the bubble's
// orange shadow printed under it. Its top edge overlaps the bubble's bottom border so
// the sheet runs straight into it.
const TAIL_W = 30;
const TAIL_H = 22;
const TAIL_FILL = "2,-1 18,-1 24,18";
const TAIL_EDGE = "2,1 24,18 18,1";
const SHADOW = 6; // matches the bubble's box-shadow offset

/** Speech bubble in the card language: ink border, orange hard shadow, tail to the host. */
export default function HostBubble({
    text,
    face,
    onDone,
    side = "left",
    tailInset = 26,
    play = true,
    facesLoading = "eager",
    className,
}: Props) {
    const reduced = useReducedMotion();
    const [progress, setProgress] = useState<TypedState>({ text: "", count: 0 });
    const doneRef = useRef(onDone);
    useEffect(() => {
        doneRef.current = onDone;
    });

    useEffect(() => {
        // Reduced motion: no timer; typedState() shows everything once `reduced` flips true.
        if (reduced || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
        if (!play) return;
        let i = 0;
        const id = window.setInterval(() => {
            i += 1;
            setProgress({ text, count: i });
            if (i >= text.length) window.clearInterval(id);
        }, MS_PER_CHAR);
        return () => window.clearInterval(id);
    }, [text, reduced, play]);

    // Progress is keyed to its text, so a new line always renders from 0 and is never done early.
    const { count, done } = typedState(progress, text, reduced);
    const notified = useRef<string | null>(null);
    useEffect(() => {
        if (done && notified.current !== text) {
            notified.current = text;
            doneRef.current?.();
        }
    }, [done, text]);

    const shown = done ? face : Math.floor(count / MOUTH_EVERY) % 2 === 0 ? "talking" : face;

    return (
        <div
            className={className}
            style={{
                position: "relative",
                display: "flex",
                alignItems: "center",
                gap: 14,
                maxWidth: 420,
                padding: "14px 18px 14px 14px",
                background: "var(--color-sheet, #fffaf3)",
                color: "var(--color-ink)",
                border: "2px solid var(--color-ink)",
                borderRadius: 18,
                boxShadow: `${SHADOW}px ${SHADOW}px 0 var(--color-orange)`,
            }}
        >
            <span
                aria-hidden="true"
                style={{
                    flex: "none",
                    width: CHIP,
                    height: CHIP,
                    borderRadius: "50%",
                    border: "2px solid var(--color-ink)",
                    overflow: "hidden",
                    background: "var(--color-paper)",
                    position: "relative",
                }}
            >
                {/* Both faces stay mounted and swap by visibility: no refetch, no blank
                    frame each time the mouth moves. */}
                {(face === "talking" ? [face] : [face, "talking" as const]).map((f) => (
                    <FaceImage key={f} face={f} hidden={f !== shown} loading={facesLoading} />
                ))}
            </span>
            <p
                style={{
                    margin: 0,
                    fontFamily: "var(--font-display), sans-serif",
                    fontWeight: 500,
                    fontSize: "clamp(0.95rem, 0.9rem + 0.25vw, 1.0625rem)",
                    lineHeight: 1.4,
                    letterSpacing: "-0.005em",
                    textWrap: "pretty",
                }}
            >
                <span style={srOnly}>{text}</span>
                {/* The untyped rest is set but invisible, so the bubble is its final size from
                    the first frame (no layout shift) and words never jump lines mid-type. */}
                <span aria-hidden="true">
                    {text.slice(0, count)}
                    {!done && (
                        <span data-bubble-caret="" style={{ display: "inline-block", width: 0, overflow: "visible", opacity: 0.4 }}>
                            |
                        </span>
                    )}
                    {/* (Shown whole where scripts don't run: globals.css.) */}
                    <span data-bubble-rest="" style={{ visibility: "hidden" }}>
                        {text.slice(count)}
                    </span>
                </span>
            </p>
            <svg
                aria-hidden="true"
                width={TAIL_W}
                height={TAIL_H + SHADOW}
                viewBox={`0 0 ${TAIL_W} ${TAIL_H + SHADOW}`}
                style={{
                    position: "absolute",
                    top: "100%",
                    [side]: tailInset,
                    overflow: "visible",
                    // Drawn leaning right; mirrored for a host on the left.
                    transform: side === "left" ? "scaleX(-1)" : undefined,
                }}
            >
                <polygon points={TAIL_FILL} transform={`translate(${SHADOW} ${SHADOW})`} fill="var(--color-orange)" />
                <polygon points={TAIL_FILL} fill="var(--color-sheet, #fffaf3)" />
                <polyline
                    points={TAIL_EDGE}
                    fill="none"
                    stroke="var(--color-ink)"
                    strokeWidth={2}
                    strokeLinejoin="miter"
                />
            </svg>
        </div>
    );
}

/** One expression, cropped to sit centred in the chip. */
function FaceImage({ face, hidden = false, loading = "eager" }: { face: HostFace; hidden?: boolean; loading?: "eager" | "lazy" }) {
    const crop = faceCrop(face, CHIP_INNER);
    const art = FACE_ART[face];
    return (
        <Image
            src={faceSrc(face)}
            alt=""
            width={art.width}
            height={art.height}
            sizes={`${Math.ceil(crop.width)}px`}
            loading={loading}
            style={{
                position: "absolute",
                width: crop.width,
                height: crop.height,
                maxWidth: "none",
                left: crop.left,
                top: crop.top,
                visibility: hidden ? "hidden" : undefined,
            }}
        />
    );
}

/**
 * Fetches a bubble's faces ahead of it (same sizes, so the same files), for a layout
 * that knows a bubble is coming, so the chip is never empty when it opens.
 */
export function HostFacesPrefetch({ faces }: { faces: readonly HostFace[] }) {
    const all = [...new Set<HostFace>([...faces, "talking"])];
    return (
        <span hidden>
            {all.map((f) => (
                <FaceImage key={f} face={f} />
            ))}
        </span>
    );
}

const srOnly: React.CSSProperties = {
    position: "absolute",
    width: 1,
    height: 1,
    margin: -1,
    padding: 0,
    overflow: "hidden",
    clip: "rect(0 0 0 0)",
    whiteSpace: "nowrap",
    border: 0,
};
