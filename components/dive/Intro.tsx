"use client";
// components/dive/Intro.tsx
// The opening. A loader that counts what's actually loading (the fonts, the ocean, the
// film), a frame that draws itself round the screen as it fills; then the film (the
// statue assembling in the deep, the climb to the surface) and a flash of light into
// the live site. Once per visit; skipped under reduced motion; skippable any time.
import { useCallback, useEffect, useRef, useState } from "react";
import { getLenis } from "@/lib/lenis";
import { oceanBus } from "@/components/ocean/bus";
import { track } from "@/lib/track";

type Film = { webm: string; mp4: string; poster: string } | null;

export default function Intro({ film }: { film: Film }) {
    const [phase, setPhase] = useState<"load" | "film" | "flash" | "done">("load");
    const [pct, setPct] = useState(0);
    const video = useRef<HTMLVideoElement>(null);
    const wantFilm = useRef(false);

    const finish = useCallback(() => {
        setPhase("flash");
        window.setTimeout(() => setPhase("done"), 900);
    }, []);

    useEffect(() => {
        const root = document.documentElement;
        const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        let seen = false;
        try {
            seen = sessionStorage.getItem("sp-intro") === "1";
        } catch {}
        wantFilm.current = !!film && !reduce && !seen;
        const parts = { fonts: false, ocean: false, film: !wantFilm.current };
        let shown = 0;
        let raf = 0;
        const target = () => (parts.fonts ? 25 : 8) + (parts.ocean ? 45 : 0) + (parts.film ? 30 : 0);
        const tick = () => {
            // Count toward what's really loaded; never jump, never stall at a fake 99.
            const t = target();
            shown += Math.max(0.15, (t - shown) * 0.06);
            shown = Math.min(shown, t);
            setPct(Math.floor(shown));
            if (shown >= 100) {
                window.setTimeout(() => {
                    if (wantFilm.current && video.current) {
                        setPhase("film");
                        track("intro_film_start");
                        void video.current.play().catch(() => finish());
                    } else finish();
                }, 350);
                return;
            }
            raf = requestAnimationFrame(tick);
        };
        raf = requestAnimationFrame(tick);
        void document.fonts.ready.then(() => (parts.fonts = true));
        const off = oceanBus.on((e) => {
            if (e.type === "ready") parts.ocean = true;
        });
        // Without the ocean (no WebGL), there's nothing to wait for.
        const noOcean = window.setInterval(() => {
            if (root.dataset.ocean === "off") parts.ocean = true;
        }, 200);
        // Never hold anyone at the door: after 12 s, go in with whatever has loaded.
        const giveUp = window.setTimeout(() => {
            parts.fonts = parts.ocean = true;
            parts.film = true;
            wantFilm.current = wantFilm.current && (video.current?.readyState ?? 0) >= 3;
        }, 12000);
        const v = video.current;
        const onReady = () => (parts.film = true);
        v?.addEventListener("canplaythrough", onReady);
        if (v && wantFilm.current) v.load();
        return () => {
            cancelAnimationFrame(raf);
            off();
            window.clearInterval(noOcean);
            window.clearTimeout(giveUp);
            v?.removeEventListener("canplaythrough", onReady);
        };
    }, [film, finish]);

    // The page waits while the opening plays.
    useEffect(() => {
        const root = document.documentElement;
        root.dataset.intro = phase;
        const lenis = getLenis();
        if (phase === "done") {
            lenis?.start();
            try {
                sessionStorage.setItem("sp-intro", "1");
            } catch {}
        } else {
            lenis?.stop();
            window.scrollTo(0, 0);
        }
    }, [phase]);

    useEffect(() => {
        if (phase !== "film") return;
        const onKey = (e: KeyboardEvent) => {
            if (e.key === "Escape" || e.key === "Enter" || e.key === " ") finish();
        };
        window.addEventListener("keydown", onKey);
        return () => window.removeEventListener("keydown", onKey);
    }, [phase, finish]);

    if (phase === "done") return null;
    const frame = Math.min(1, pct / 100);
    return (
        <div className="dv-intro" data-phase={phase} aria-hidden={phase !== "load" ? undefined : true}>
            {/* The frame draws itself round the screen: top, right, bottom, left. */}
            <div className="dv-intro-frame" aria-hidden="true">
                {(["t", "r", "b", "l"] as const).map((side, i) => (
                    <i key={side} data-side={side} style={{ transform: `scale${i % 2 ? "Y" : "X"}(${Math.min(1, Math.max(0, frame * 4 - i))})` }} />
                ))}
            </div>
            <p className="dv-intro-corner dv-intro-tl">Sarthak Parulekar</p>
            <p className="dv-intro-corner dv-intro-tr">Portfolio — 2026</p>
            <p className="dv-intro-corner dv-intro-bl">Indore, India</p>
            <p className="dv-intro-count" aria-live="polite">
                {String(pct).padStart(3, "0")}
            </p>
            <p className="dv-intro-label">
                <span>[</span> Descending <span>]</span>
            </p>
            {film && (
                <video ref={video} className="dv-intro-film" muted playsInline preload="none" poster={film.poster} onEnded={finish}>
                    <source src={film.webm} type="video/webm" />
                    <source src={film.mp4} type="video/mp4" />
                </video>
            )}
            {phase === "film" && (
                <button type="button" className="dv-intro-skip" onClick={finish}>
                    Skip intro
                </button>
            )}
            <div className="dv-intro-flash" aria-hidden="true" />
        </div>
    );
}
