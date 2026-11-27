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

// The film hands over to the site's own flash as its last moments wash out to light:
// the flash carries that wash on into the page.
const HANDOFF = 6.6;
// Once everything else has loaded, wait this long at most for the film (phones often
// won't fetch video ahead of play); past it, go in without the film.
const FILM_GRACE = 3000;
// The opening plays on a full page load only, not when coming back from another page.
let openedThisLoad = false;
// Set before paint on a Back/Forward load in a visit that has seen the opening.
const isBack = () => document.documentElement.hasAttribute("data-back");

export default function Intro({ film }: { film: Film }) {
    const [phase, setPhase] = useState<"load" | "film" | "flash" | "done">(() => (openedThisLoad ? "done" : "load"));
    const [pct, setPct] = useState(0);
    const video = useRef<HTMLVideoElement>(null);
    const wantFilm = useRef(false);
    const finishing = useRef(false);

    const finish = useCallback(() => {
        if (finishing.current) return;
        finishing.current = true;
        setPhase("flash");
        window.setTimeout(() => setPhase("done"), 900);
    }, []);

    useEffect(() => {
        if (openedThisLoad || isBack()) return;
        const root = document.documentElement;
        const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        const saveData = !!(navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData;
        let seen = false;
        try {
            seen = sessionStorage.getItem("sp-intro") === "1";
        } catch {}
        wantFilm.current = !!film && !reduce && !seen && !saveData;
        let restReadyAt = 0;
        const parts = { fonts: false, ocean: false, film: !wantFilm.current };
        let shown = 0;
        let raf = 0;
        const target = () => (parts.fonts ? 25 : 8) + (parts.ocean ? 45 : 0) + (parts.film ? 30 : 0);
        const tick = () => {
            if (parts.fonts && parts.ocean && !parts.film) {
                restReadyAt ||= performance.now();
                if (performance.now() - restReadyAt > FILM_GRACE) {
                    wantFilm.current = false;
                    parts.film = true;
                }
            }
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
        // If the film can't load at all, go in without it straight away.
        const onFail = () => {
            wantFilm.current = false;
            parts.film = true;
        };
        const lastSource = v?.querySelector("source:last-of-type");
        v?.addEventListener("canplaythrough", onReady);
        v?.addEventListener("error", onFail);
        lastSource?.addEventListener("error", onFail);
        if (v && wantFilm.current) v.load();
        return () => {
            cancelAnimationFrame(raf);
            off();
            window.clearInterval(noOcean);
            window.clearTimeout(giveUp);
            v?.removeEventListener("canplaythrough", onReady);
            v?.removeEventListener("error", onFail);
            lastSource?.removeEventListener("error", onFail);
        };
    }, [film, finish]);

    // The page waits while the opening plays.
    useEffect(() => {
        const root = document.documentElement;
        if (isBack()) {
            // Leave the page as the browser restores it: no scroll lock, no jump to the top.
            openedThisLoad = true;
            root.dataset.intro = "done";
            return;
        }
        root.dataset.intro = phase;
        const lenis = getLenis();
        if (phase === "done") {
            openedThisLoad = true;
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
                <video
                    ref={video}
                    className="dv-intro-film"
                    muted
                    playsInline
                    preload="none"
                    poster={film.poster}
                    onTimeUpdate={(e) => e.currentTarget.currentTime >= HANDOFF && finish()}
                    onEnded={finish}
                >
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
