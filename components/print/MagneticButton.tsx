"use client";

import {
    useEffect,
    useRef,
    type AnchorHTMLAttributes,
    type ButtonHTMLAttributes,
    type ReactNode,
} from "react";
import gsap from "gsap";
import { prefersReducedMotion, useReducedMotion } from "./useReducedMotion";

// A primary button that leans towards the pointer, its label leaning a little further,
// then eases back to rest. A short, capped pull: precise, never springy.
//
// The motion lives on a wrapper, not the button: `.btn-ink` / `.btn-paper` keep their
// own CSS hover lift and shadow swap, which a GSAP transform on the same element would
// override (and their `transition: transform` would turn into lag).
// Mouse only, and off entirely under reduced motion.

type Box = { left: number; top: number; width: number; height: number };

/**
 * How far the button should move for a pointer at (px, py): `strength` of the
 * pointer's offset from the box's centre, capped at `max` px along the same direction.
 */
export function magneticPull(px: number, py: number, box: Box, strength: number, max: number) {
    const x = (px - (box.left + box.width / 2)) * strength;
    const y = (py - (box.top + box.height / 2)) * strength;
    const len = Math.hypot(x, y);
    const k = len > max ? max / len : 1;
    return { x: x * k, y: y * k };
}

/** Extra lean of the label inside the button, as a fraction of the button's pull. */
const LABEL_LEAN = 0.45;
const MAX_PULL = 12;

type Base = {
    children: ReactNode;
    /** Classes for the button itself, e.g. `btn-ink`. */
    className?: string;
    /** Fraction of the pointer's offset from centre the button follows. */
    strength?: number;
};
type AsLink = Base & Omit<AnchorHTMLAttributes<HTMLAnchorElement>, keyof Base> & { href: string };
type AsButton = Base & Omit<ButtonHTMLAttributes<HTMLButtonElement>, keyof Base> & { href?: undefined };
export type MagneticButtonProps = AsLink | AsButton;

export default function MagneticButton({ children, className, strength = 0.3, ...rest }: MagneticButtonProps) {
    const zoneRef = useRef<HTMLSpanElement>(null);
    const labelRef = useRef<HTMLSpanElement>(null);
    const reduced = useReducedMotion();

    useEffect(() => {
        const zone = zoneRef.current;
        const label = labelRef.current;
        const target = zone?.firstElementChild as HTMLElement | null;
        if (!zone || !label || !target) return;
        if (reduced || prefersReducedMotion()) return;
        if (!window.matchMedia("(hover: hover) and (pointer: fine)").matches) return;

        const ctx = gsap.context(() => {
            const ease = { duration: 0.55, ease: "power3.out" };
            const zoneX = gsap.quickTo(zone, "x", ease);
            const zoneY = gsap.quickTo(zone, "y", ease);
            const labelX = gsap.quickTo(label, "x", ease);
            const labelY = gsap.quickTo(label, "y", ease);

            const pull = (x: number, y: number) => {
                zoneX(x);
                zoneY(y);
                labelX(x * LABEL_LEAN);
                labelY(y * LABEL_LEAN);
            };

            const onMove = (e: PointerEvent) => {
                if (e.pointerType !== "mouse") return;
                // Measure from where the button sits at rest, not where it's been pulled to.
                const r = zone.getBoundingClientRect();
                const dx = Number(gsap.getProperty(zone, "x")) || 0;
                const dy = Number(gsap.getProperty(zone, "y")) || 0;
                const box = { left: r.left - dx, top: r.top - dy, width: r.width, height: r.height };
                const p = magneticPull(e.clientX, e.clientY, box, strength, MAX_PULL);
                pull(p.x, p.y);
            };
            const onLeave = () => pull(0, 0);

            target.addEventListener("pointermove", onMove);
            target.addEventListener("pointerleave", onLeave);
            return () => {
                target.removeEventListener("pointermove", onMove);
                target.removeEventListener("pointerleave", onLeave);
            };
        }, zone);

        return () => ctx.revert();
    }, [reduced, strength]);

    const label = (
        // Carries the button's own gap, so `text ↗` keeps its spacing.
        <span ref={labelRef} className="inline-flex items-center [gap:inherit]">
            {children}
        </span>
    );

    return (
        <span ref={zoneRef} className="inline-block">
            {rest.href !== undefined ? (
                <a {...(rest as AnchorHTMLAttributes<HTMLAnchorElement>)} className={className}>
                    {label}
                </a>
            ) : (
                <button type="button" {...(rest as ButtonHTMLAttributes<HTMLButtonElement>)} className={className}>
                    {label}
                </button>
            )}
        </span>
    );
}
