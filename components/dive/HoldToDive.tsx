"use client";
// components/dive/HoldToDive.tsx
// "Dive in": a click goes straight down to the next section; holding it fills a ring
// first, and the ocean takes you down when it's full.
import { useRef, useState } from "react";
import { getLenis } from "@/lib/lenis";
import { track } from "@/lib/track";

const HOLD_MS = 700;

export default function HoldToDive({ to }: { to: string }) {
    const [hold, setHold] = useState(false);
    const timer = useRef(0);
    const go = () => {
        const el = document.getElementById(to);
        if (!el) return;
        track("dive_start");
        const y = el.getBoundingClientRect().top + window.scrollY;
        const lenis = getLenis();
        if (lenis) lenis.scrollTo(y, { duration: 2.4 });
        else el.scrollIntoView({ behavior: "smooth" });
    };
    const start = () => {
        setHold(true);
        window.clearTimeout(timer.current);
        timer.current = window.setTimeout(() => {
            setHold(false);
            go();
        }, HOLD_MS);
    };
    const stop = () => {
        setHold(false);
        window.clearTimeout(timer.current);
    };
    return (
        <a
            href={`#${to}`}
            className="dv-btn dv-btn-primary dv-dive"
            data-hold={hold || undefined}
            onPointerDown={start}
            onPointerUp={stop}
            onPointerLeave={stop}
            onClick={(e) => {
                e.preventDefault();
                stop();
                go();
            }}
        >
            <span className="dv-dive-ring" aria-hidden="true" />
            Dive in <span aria-hidden="true">↓</span>
        </a>
    );
}
