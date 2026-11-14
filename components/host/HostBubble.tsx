"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import useReducedMotion from "@/components/print/useReducedMotion";
import { faceSrc, typedState, type HostFace, type TypedState } from "./host";

type Props = {
    text: string;
    face: HostFace;
    onDone?: () => void;
    /** Which side the host stands on; the tail points that way. */
    side?: "left" | "right";
    className?: string;
};

const MS_PER_CHAR = 22;
const MOUTH_EVERY = 3; // characters between talking/rest face swaps

/** Speech bubble in the card language: ink border, orange hard shadow, tail to the host. */
export default function HostBubble({ text, face, onDone, side = "left", className }: Props) {
    const reduced = useReducedMotion();
    const [progress, setProgress] = useState<TypedState>({ text: "", count: 0 });
    const doneRef = useRef(onDone);
    useEffect(() => {
        doneRef.current = onDone;
    });

    useEffect(() => {
        // Reduced motion: no timer; typedState() shows everything once `reduced` flips true.
        if (reduced || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
        let i = 0;
        const id = window.setInterval(() => {
            i += 1;
            setProgress({ text, count: i });
            if (i >= text.length) window.clearInterval(id);
        }, MS_PER_CHAR);
        return () => window.clearInterval(id);
    }, [text, reduced]);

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
    const tailLeft = side === "left";

    return (
        <div
            className={className}
            style={{
                position: "relative",
                display: "flex",
                alignItems: "center",
                gap: 14,
                maxWidth: 420,
                padding: "16px 18px",
                background: "var(--color-sheet, #fffaf3)",
                color: "var(--color-ink)",
                border: "2px solid var(--color-ink)",
                borderRadius: 18,
                boxShadow: "6px 6px 0 var(--color-orange)",
            }}
        >
            <span
                aria-hidden="true"
                style={{
                    flex: "none",
                    width: 52,
                    height: 52,
                    borderRadius: "50%",
                    border: "2px solid var(--color-ink)",
                    overflow: "hidden",
                    background: "var(--color-paper)",
                    position: "relative",
                }}
            >
                <Image
                    src={faceSrc(shown)}
                    alt=""
                    width={364}
                    height={381}
                    style={{ position: "absolute", width: "150%", maxWidth: "none", left: "-25%", top: "-6%" }}
                />
            </span>
            <p style={{ margin: 0, fontFamily: "var(--font-serif)", fontSize: "1.25rem", lineHeight: 1.3 }}>
                <span className="sr-only" style={srOnly}>
                    {text}
                </span>
                <span aria-hidden="true">
                    {text.slice(0, count)}
                    {!done && <span style={{ opacity: 0.4 }}>|</span>}
                </span>
            </p>
            {/* tail: ink triangle with a sheet-coloured one on top to fake the border */}
            <span
                aria-hidden="true"
                style={{
                    position: "absolute",
                    bottom: -14,
                    [tailLeft ? "left" : "right"]: 28,
                    width: 0,
                    height: 0,
                    borderLeft: "10px solid transparent",
                    borderRight: "10px solid transparent",
                    borderTop: "14px solid var(--color-ink)",
                    transform: tailLeft ? "skewX(20deg)" : "skewX(-20deg)",
                }}
            />
            <span
                aria-hidden="true"
                style={{
                    position: "absolute",
                    bottom: -9,
                    [tailLeft ? "left" : "right"]: 30,
                    width: 0,
                    height: 0,
                    borderLeft: "8px solid transparent",
                    borderRight: "8px solid transparent",
                    borderTop: "11px solid var(--color-sheet, #fffaf3)",
                    transform: tailLeft ? "skewX(20deg)" : "skewX(-20deg)",
                }}
            />
        </div>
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
