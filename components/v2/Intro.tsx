"use client";
// components/v2/Intro.tsx
// The opening, once per visit. First the loader: in the server's HTML, so it's there from
// the first paint; a counter 000→100 driven by the film's real progress (ui/loader.ts), a
// gold hairline, the name. At 100 it leaves (the digits slide out of their masks, the
// rule draws closed, the frame fades) into the film; the film plays over the live world,
// and as it washes into light the white lifts away to reveal the same trident, live,
// under the surface. The world's own opening (Stage) waits for the "v2:handoff" event.
// Skipped (straight to the world) for repeat visits in a session, reduced motion and
// data-saving connections; a film that can't load sends the loader straight into the
// world (no white).
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { track } from "@/lib/track";
import { boot } from "./ui/loader";
import { Arrow } from "./ui/Arrow";

const HANDOFF = 6.6; // s: the film is white by now
const HOLD = 220; // ms the counter rests on 100 before it leaves
const LEAVE = 640; // ms of the loader's exit before the film fades in
const DROP = 1150; // ms of the loader's exit straight into the world
const SLOW_AT = 4.4; // s: where the film slows if the world isn't ready yet (early: busy pages report late)
const SLOW_MAX = 4500; // ms of slow motion at most

export const FILM = { webm: "/intro/intro.webm", mp4: "/intro/intro.mp4", poster: "/intro/intro-poster.jpg" };

// Runs during the HTML parse, right after the loader's markup (document.currentScript is
// this script, its parent the intro element).
const BOOT = `(${boot.toString()})(document.currentScript.parentNode)`;
const subscribe = () => () => {};

type Phase = "wait" | "leave" | "drop" | "film" | "white" | "gone";

export default function Intro() {
    const rootRef = useRef<HTMLDivElement>(null);
    const video = useRef<HTMLVideoElement>(null);
    const [phase, setPhase] = useState<Phase>("wait");
    const ph = useRef<Phase>("wait");
    const done = useRef(false);
    // True on the server and while hydrating its HTML (where the boot script has already
    // run); false on a client-side visit, where a printed script would never run.
    const fromServer = useSyncExternalStore(
        subscribe,
        () => false,
        () => true,
    );

    useEffect(() => {
        const el = rootRef.current!;
        const v = video.current!;
        const root = document.documentElement;
        const go = (p: Phase) => {
            ph.current = p;
            setPhase(p);
        };
        // Stage waits on data-v2-film="playing": take it down before saying so.
        const handoff = () => {
            delete root.dataset.v2Film;
            window.dispatchEvent(new Event("v2:handoff"));
        };

        const S = boot(el);
        if (!S || S.state === "stop") {
            // No film this visit (or the loader gave up waiting for this script).
            if (S && !done.current) handoff();
            done.current = true;
            root.removeAttribute("data-v2-load");
            const id = requestAnimationFrame(() => go("gone"));
            return () => cancelAnimationFrame(id);
        }
        S.ack = true;
        if (!done.current) root.dataset.v2Film = "playing";

        // Out of the loader straight into the world: no film, no white.
        const drop = (how?: string) => {
            if (done.current) return;
            done.current = true;
            if (!S.state) S.state = "skip";
            v.pause();
            handoff();
            if (how) track("intro_film_end", { how });
            go("drop");
            window.setTimeout(() => go("gone"), DROP);
        };
        const finish = (how: string) => {
            if (done.current) return;
            if (ph.current !== "film") return drop(how);
            done.current = true;
            v.playbackRate = 1;
            handoff();
            track("intro_film_end", { how });
            go("white");
            window.setTimeout(() => go("gone"), 1300);
        };
        const leave = () => {
            if (done.current || ph.current !== "wait") return;
            go("leave");
            window.setTimeout(() => {
                if (done.current || ph.current !== "leave") return;
                go("film");
                track("intro_film_start");
                void v.play().catch(() => finish("blocked"));
            }, LEAVE);
        };
        const onLoad = () => {
            if (S.state === "done") window.setTimeout(leave, HOLD);
            else if (S.state === "fail") drop("unavailable");
        };
        // If the world is still preparing (a weak GPU) as the film nears its end, its last
        // push-in eases into slow motion until the world is ready (video plays off the main
        // thread, so it stays smooth), then runs on to the white at full speed.
        // Speed changes go in two steps (one per time update), never a jump.
        let slowSince = 0;
        const ease = (to: number) => {
            const r = v.playbackRate;
            v.playbackRate = r === to ? to : Math.abs(r - to) <= 0.45 ? to : 0.6;
        };
        const onReady = () => {
            if (!done.current && v.playbackRate < 1) ease(1);
        };
        const onTime = () => {
            if (v.currentTime >= HANDOFF) return finish("played");
            if (done.current) return;
            if ("v2Ready" in root.dataset) {
                if (v.playbackRate < 1) ease(1);
                return;
            }
            if (v.currentTime >= SLOW_AT) {
                const now = performance.now();
                if (!slowSince) slowSince = now;
                // At most SLOW_MAX ms of slow motion: then on, ready or not.
                ease(now - slowSince > SLOW_MAX ? 1 : 0.3);
            }
        };
        window.addEventListener("v2:ready", onReady);
        const onEnded = () => finish("played");
        const onError = () => ph.current === "film" && finish("error");
        const onKey = (e: KeyboardEvent) => {
            if (e.key === "Escape" || e.key === "Enter" || e.key === " ") finish("skipped");
        };
        el.addEventListener("v2:load", onLoad);
        v.addEventListener("timeupdate", onTime);
        v.addEventListener("ended", onEnded);
        v.addEventListener("error", onError);
        window.addEventListener("keydown", onKey);
        // The counter may have reached 100 before this ran.
        const id = S.state ? requestAnimationFrame(onLoad) : 0;
        return () => {
            cancelAnimationFrame(id);
            el.removeEventListener("v2:load", onLoad);
            v.removeEventListener("timeupdate", onTime);
            v.removeEventListener("ended", onEnded);
            v.removeEventListener("error", onError);
            window.removeEventListener("keydown", onKey);
            window.removeEventListener("v2:ready", onReady);
        };
    }, []);

    useEffect(() => {
        if (phase === "gone") document.documentElement.removeAttribute("data-v2-load");
    }, [phase]);

    if (phase === "gone") return null;
    return (
        <div ref={rootRef} className="v2-intro" data-phase={phase} aria-hidden="true">
            {/* preload="none": nothing downloads until the loader decides this visit plays it. */}
            <video ref={video} muted playsInline preload="none" poster={FILM.poster} className="v2-intro-film" suppressHydrationWarning>
                <source src={FILM.webm} type="video/webm" />
                <source src={FILM.mp4} type="video/mp4" />
            </video>
            <div className="v2-load">
                <div className="v2-load-top">
                    <p className="v2-load-name">
                        <span className="v2-load-m">
                            <span>Sarthak Parulekar</span>
                        </span>
                    </p>
                    <p className="v2-load-n">
                        {[0, 1, 2].map((k) => (
                            <span key={k} className="v2-load-d" style={{ ["--k" as string]: k }}>
                                <span data-load-d="" suppressHydrationWarning>
                                    0
                                </span>
                            </span>
                        ))}
                    </p>
                </div>
                <span className="v2-load-rule">
                    <i data-load-fill="" suppressHydrationWarning />
                </span>
                <p className="v2-mono v2-load-line">
                    <span className="v2-load-m">
                        <span>Full-stack &amp; AI engineer</span>
                    </span>
                </p>
            </div>
            {fromServer && <script suppressHydrationWarning dangerouslySetInnerHTML={{ __html: BOOT }} />}
            <div className="v2-intro-white" />
            {phase !== "white" && phase !== "drop" && (
                <button
                    type="button"
                    className="v2-mono v2-link v2-go v2-intro-skip"
                    onClick={() => {
                        const v = video.current;
                        if (v) v.pause();
                        window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
                    }}
                >
                    <span className="v2-u">Skip</span> <Arrow d="se" />
                </button>
            )}
        </div>
    );
}
