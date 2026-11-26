"use client";
// components/hud/Hud.tsx
// The frame around the lake, three things only: the wordmark, the scrubber (where you
// are, by name), and sound. Its ink follows the sky (html[data-ink], set by the lake).
import { useSyncExternalStore } from "react";
import { lakeSound } from "@/components/world/sound";
import Scrubber from "./Scrubber";
import Cursor from "./Cursor";
import HoverScramble from "./HoverScramble";

function SoundToggle() {
    const on = useSyncExternalStore(lakeSound.subscribe, lakeSound.isEnabled, () => false);
    return (
        <button type="button" className="hud-sound" aria-pressed={on} onClick={() => lakeSound.toggle()} aria-label={on ? "Sound on" : "Sound off"}>
            <span className="hud-bars" data-on={on} aria-hidden="true">
                <i />
                <i />
                <i />
                <i />
                <i />
            </span>
            <span className="hud-sound-word" aria-hidden="true">
                Sound
            </span>
        </button>
    );
}

export default function Hud() {
    return (
        <>
            <header className="hud" data-hud="">
                <a href="#top" className="hud-mark" aria-label="Sarthak Parulekar, back to the top">
                    <span>Sarthak</span> <span>Parulekar</span>
                </a>
                <Scrubber />
                <SoundToggle />
            </header>
            <Cursor />
            <HoverScramble />
        </>
    );
}
