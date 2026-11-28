"use client";
// components/v2/SoundToggle.tsx
// "Sound off / on", bottom left. Off by default; remembered between visits, but it only
// starts after a click (browsers won't play sound before a gesture).
import { useEffect, useState } from "react";
import { setSound, soundPreferred, soundVisible } from "./sound";
import { track } from "@/lib/track";

export default function SoundToggle() {
    const [on, setOn] = useState(false);
    const [wanted, setWanted] = useState(false);

    useEffect(() => {
        const pref = soundPreferred();
        const id = requestAnimationFrame(() => setWanted(pref));
        const onVis = () => soundVisible(document.visibilityState === "visible");
        document.addEventListener("visibilitychange", onVis);
        return () => {
            cancelAnimationFrame(id);
            document.removeEventListener("visibilitychange", onVis);
        };
    }, []);

    // A returning visitor who had sound on gets it back at their first click anywhere.
    useEffect(() => {
        if (!wanted || on) return;
        const start = () => {
            setSound(true);
            setOn(true);
        };
        window.addEventListener("pointerdown", start, { once: true });
        return () => window.removeEventListener("pointerdown", start);
    }, [wanted, on]);

    return (
        <button
            type="button"
            className="v2-mono v2-link v2-sound"
            aria-pressed={on}
            onClick={() => {
                const next = !on;
                setSound(next);
                setOn(next);
                setWanted(next);
                track("sound_toggle", { on: next });
            }}
        >
            <i aria-hidden="true" data-on={on || undefined} />
            {on ? "Sound on" : "Sound off"}
        </button>
    );
}
