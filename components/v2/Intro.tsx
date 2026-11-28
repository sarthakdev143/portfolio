"use client";
// components/v2/Intro.tsx
// The opening film, once per visit: it plays over the live world, and as it washes into
// light the white lifts away to reveal the same trident, live, under the surface. The
// world's own opening (Stage) waits for the "v2:handoff" event while the film plays.
// Skipped (straight to the world) for repeat visits in a session, reduced motion,
// data-saving connections, or a film that can't load in time.
import { useEffect, useRef, useState } from "react";
import { track } from "@/lib/track";

const HANDOFF = 6.6; // s: the film is white by now
const GIVE_UP = 9000; // ms to wait for the film before going straight in

export const FILM = { webm: "/intro/intro.webm", mp4: "/intro/intro.mp4", poster: "/intro/intro-poster.jpg" };

export default function Intro() {
    const video = useRef<HTMLVideoElement>(null);
    const [phase, setPhase] = useState<"wait" | "film" | "white" | "gone">("wait");
    const done = useRef(false);

    useEffect(() => {
        const root = document.documentElement;
        const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        const saveData = !!(navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData;
        let seen = false;
        try {
            seen = sessionStorage.getItem("v2-film") === "1";
        } catch {}
        const finish = (how: string) => {
            if (done.current) return;
            done.current = true;
            delete root.dataset.v2Film;
            window.dispatchEvent(new Event("v2:handoff"));
            track("intro_film_end", { how });
            setPhase("white");
            window.setTimeout(() => setPhase("gone"), 1300);
        };
        if (seen || reduce || saveData) {
            done.current = true;
            const id = requestAnimationFrame(() => setPhase("gone"));
            return () => cancelAnimationFrame(id);
        }
        root.dataset.v2Film = "playing";
        try {
            sessionStorage.setItem("v2-film", "1");
        } catch {}
        const v = video.current!;
        const giveUp = window.setTimeout(() => {
            if (v.readyState < 3) {
                done.current = true;
                delete root.dataset.v2Film;
                window.dispatchEvent(new Event("v2:handoff"));
                setPhase("gone");
            }
        }, GIVE_UP);
        const start = () => {
            window.clearTimeout(giveUp);
            setPhase("film");
            track("intro_film_start");
            void v.play().catch(() => finish("blocked"));
        };
        const onTime = () => v.currentTime >= HANDOFF && finish("played");
        const onKey = (e: KeyboardEvent) => {
            if (e.key === "Escape" || e.key === "Enter" || e.key === " ") finish("skipped");
        };
        v.addEventListener("canplaythrough", start, { once: true });
        v.addEventListener("timeupdate", onTime);
        v.addEventListener("ended", () => finish("played"));
        v.addEventListener("error", () => finish("error"));
        window.addEventListener("keydown", onKey);
        v.load();
        return () => {
            window.clearTimeout(giveUp);
            v.removeEventListener("timeupdate", onTime);
            window.removeEventListener("keydown", onKey);
        };
    }, []);

    if (phase === "gone") return null;
    return (
        <div className="v2-intro" data-phase={phase} aria-hidden="true">
            <video ref={video} muted playsInline preload="auto" poster={FILM.poster} className="v2-intro-film">
                <source src={FILM.webm} type="video/webm" />
                <source src={FILM.mp4} type="video/mp4" />
            </video>
            <div className="v2-intro-white" />
            {phase !== "white" && (
                <button
                    type="button"
                    className="v2-mono v2-link v2-intro-skip"
                    onClick={() => {
                        const v = video.current;
                        if (v) v.pause();
                        window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
                    }}
                >
                    Skip ↘
                </button>
            )}
        </div>
    );
}
