"use client";

import Image from "next/image";
import { useEffect, useRef } from "react";
import useReducedMotion from "@/components/print/useReducedMotion";
import { POSE_SIZE, poseSrc, type HostFace, type HostPose } from "./model";

type Props = {
    pose: HostPose;
    /** Reserved for callers that pair the host with an expression; the body art carries its own face. */
    face?: HostFace;
    size?: "lg" | "md";
    /** Any CSS height, overriding `size` when a layout sizes the host itself (e.g. "100%"). */
    height?: string;
    /** next/image `sizes`, for a layout that knows how wide the host renders. */
    sizes?: string;
    className?: string;
};

// Rendered height in CSS; width follows each pose's aspect ratio.
const HEIGHT = { lg: "min(78vh, 640px)", md: "min(52vh, 420px)" } as const;

/**
 * The illustrated host. Pose changes swap the image with a 120 ms scale "pop";
 * a slow breathing loop runs from the feet. No filters, no walking.
 */
export default function Host({
    pose,
    face,
    size = "lg",
    height: cssHeight,
    sizes = "(max-width: 768px) 60vw, 380px",
    className,
}: Props) {
    const reduced = useReducedMotion();
    const popRef = useRef<HTMLDivElement>(null);
    const first = useRef(true);
    const { width, height } = POSE_SIZE[pose];

    useEffect(() => {
        if (first.current) {
            first.current = false;
            return;
        }
        const el = popRef.current;
        if (!el || reduced || typeof el.animate !== "function") return;
        const a = el.animate(
            [
                { transform: "scale(1.04, 0.96)" },
                { transform: "scale(0.985, 1.015)", offset: 0.6 },
                { transform: "scale(1, 1)" },
            ],
            { duration: 120, easing: "cubic-bezier(0.22, 1, 0.36, 1)" },
        );
        return () => a.cancel();
    }, [pose, reduced]);

    return (
        <div
            className={className}
            data-host-pose={pose}
            data-host-face={face}
            style={{ height: cssHeight ?? HEIGHT[size], aspectRatio: `${width} / ${height}`, position: "relative" }}
        >
            <div
                className={reduced ? undefined : "host-breathe"}
                style={{ width: "100%", height: "100%", transformOrigin: "50% 100%" }}
            >
                <div ref={popRef} style={{ width: "100%", height: "100%", transformOrigin: "50% 100%" }}>
                    <Image
                        src={poseSrc(pose)}
                        alt="Illustration of Sarthak"
                        width={width}
                        height={height}
                        preload={pose === "wave"}
                        sizes={sizes}
                        style={{ width: "100%", height: "100%", objectFit: "contain", objectPosition: "bottom" }}
                    />
                </div>
            </div>
            <style>{`
                @keyframes host-breathe {
                    0%, 100% { transform: scale(1.006); }
                    50% { transform: scale(1.014); }
                }
                .host-breathe { animation: host-breathe 3.2s ease-in-out infinite; }
                @media (prefers-reduced-motion: reduce) { .host-breathe { animation: none; } }
            `}</style>
        </div>
    );
}
