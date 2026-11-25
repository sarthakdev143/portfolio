"use client";
// components/hud/Hud.tsx
// The frame around the lake: wordmark, the scrubber, the chapters, sound, and the
// lake's clock. Its ink follows the sky (html[data-ink], set by the lake).
import { useEffect, useRef, useSyncExternalStore } from "react";
import { lakeBus } from "@/components/world/bus";
import { lakeSound } from "@/components/world/sound";
import { clockLabel, lightLabel } from "@/components/world/state";
import { scrambleInto } from "@/components/world/scramble";
import Scrubber from "./Scrubber";
import Reticle from "./Reticle";

const NAV = [
    { href: "#work", label: "Work" },
    { href: "#index", label: "Index" },
    { href: "#record", label: "Record" },
    { href: "#contact", label: "Contact" },
];

function SoundToggle() {
    const on = useSyncExternalStore(lakeSound.subscribe, lakeSound.isEnabled, () => false);
    return (
        <button type="button" className="hud-sound" aria-pressed={on} onClick={() => lakeSound.toggle()}>
            <span className="hud-bars" data-on={on} aria-hidden="true">
                <i />
                <i />
                <i />
                <i />
            </span>
            Sound <span className="hud-dim">{on ? "On" : "Off"}</span>
        </button>
    );
}

function LakeClock() {
    const snap = useSyncExternalStore(lakeBus.subscribe, lakeBus.get, lakeBus.server);
    const lightRef = useRef<HTMLSpanElement>(null);
    const light = lightLabel(snap.minutes);
    const shown = useRef(light);
    useEffect(() => {
        const el = lightRef.current;
        if (!el || shown.current === light) return;
        shown.current = light;
        return scrambleInto(el, light, 420);
    }, [light]);
    return (
        <p className="hud-clock" aria-hidden="true">
            <span className="hud-dim">Lake time</span> {clockLabel(snap.minutes)} <span className="hud-dim">·</span>{" "}
            <span ref={lightRef}>{light}</span>
        </p>
    );
}

export default function Hud() {
    return (
        <>
            <header className="hud">
                <a href="#top" className="hud-mark" aria-label="Sarthak Parulekar, back to the top">
                    Sarthak Parulekar
                </a>
                <Scrubber />
                <nav className="hud-nav" aria-label="Chapters">
                    {NAV.map((n) => (
                        <a key={n.href} href={n.href}>
                            {n.label}
                        </a>
                    ))}
                    <SoundToggle />
                </nav>
            </header>
            <LakeClock />
            <Reticle />
        </>
    );
}
