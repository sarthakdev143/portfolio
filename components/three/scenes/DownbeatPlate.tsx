"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import SceneCanvas from "../SceneCanvas";
import type { PrintScene } from "../pipeline";
import type { BeatMap } from "./waveform.layout";

// Downbeat's plate: the waveform record (scenes/waveform), and the song it's pressed
// from. The song is Sarthak's own, "Beyond the Hours". It never plays by itself: the
// <audio> element doesn't exist until the visitor asks for it, and it stops when the
// chapter leaves the screen (the only control is here). While it plays, the record runs
// on the song's position and its real beat map; otherwise on a silent 128 BPM clock.

const SONG = "/audio/beyond-the-hours.mp3";
const BEATS = "/audio/beyond-the-hours.beats.json";
const TITLE = "Beyond the Hours";

type Deck = "idle" | "loading" | "playing" | "paused";

const mmss = (s: number) => {
    const t = Math.max(0, Math.floor(s));
    return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, "0")}`;
};

export default function DownbeatPlate() {
    const rootRef = useRef<HTMLDivElement>(null);
    const audioRef = useRef<HTMLAudioElement | null>(null);
    const [deck, setDeck] = useState<Deck>("idle");
    const [at, setAt] = useState(0);
    const [duration, setDuration] = useState(0);

    const playing = useCallback(() => {
        const a = audioRef.current;
        return !!a && !a.paused && !a.ended;
    }, []);

    const load = useCallback(async (): Promise<PrintScene> => {
        const [{ createWaveformScene }, map] = await Promise.all([
            import("./waveform"),
            fetch(BEATS).then((r) => {
                if (!r.ok) throw new Error(`beat map: ${r.status}`);
                return r.json() as Promise<BeatMap>;
            }),
        ]);
        // Phones get half the bars: at their size 128 would merge into one grey band.
        return createWaveformScene(map, { playing }, { bars: window.innerWidth < 768 ? 64 : 128 });
    }, [playing]);

    const clock = useCallback((wall: number) => (playing() ? audioRef.current!.currentTime : wall), [playing]);

    const toggle = async () => {
        let a = audioRef.current;
        if (!a) {
            a = new Audio(SONG);
            a.preload = "auto";
            a.addEventListener("playing", () => setDeck("playing"));
            a.addEventListener("waiting", () => setDeck("loading"));
            a.addEventListener("pause", () => setDeck("paused"));
            a.addEventListener("ended", () => setDeck("paused"));
            a.addEventListener("timeupdate", () => setAt(a!.currentTime));
            a.addEventListener("loadedmetadata", () => setDuration(a!.duration));
            audioRef.current = a;
        }
        if (!a.paused && !a.ended) {
            a.pause();
            return;
        }
        setDeck("loading");
        try {
            await a.play();
        } catch {
            setDeck(a.currentTime > 0 ? "paused" : "idle");
        }
    };

    // The only control is on this plate, so the song stops once the chapter is off screen.
    useEffect(() => {
        const section = rootRef.current?.closest("section");
        if (!section) return;
        const io = new IntersectionObserver(([entry]) => {
            if (!entry.isIntersecting) audioRef.current?.pause();
        });
        io.observe(section);
        return () => io.disconnect();
    }, []);

    useEffect(
        () => () => {
            const a = audioRef.current;
            if (!a) return;
            a.pause();
            a.removeAttribute("src");
            a.load();
        },
        [],
    );

    const on = deck === "playing" || deck === "loading";

    return (
        <div ref={rootRef} className="absolute inset-0">
            <SceneCanvas
                load={load}
                clock={clock}
                fallback="/scenes/downbeat.webp"
                label={`A vinyl record printed in blue and orange halftone, ringed by 128 bars: the waveform of "${TITLE}", the song Downbeat was built around.`}
            />

            <div className="pointer-events-none absolute inset-x-0 top-0 flex items-start justify-between gap-4 p-4 sm:p-5">
                <p className="t-label t-label-ink">
                    Side A<span className="t-slash" aria-hidden="true">/</span>
                    <span className="normal-case">{TITLE}</span>
                </p>
                <p className="t-label tabular-nums">128 BPM</p>
            </div>

            <div className="absolute inset-x-0 bottom-0 flex items-end justify-between gap-4 p-4 sm:p-5">
                <button
                    type="button"
                    onClick={toggle}
                    className="flex items-center gap-2.5 rounded-full border-[1.5px] border-ink bg-sheet py-2 pl-2 pr-4 font-mono text-[11px] font-semibold uppercase leading-none tracking-[0.08em] text-ink shadow-[3px_3px_0_var(--color-ink)] transition-[box-shadow,transform] duration-200 hover:-translate-x-px hover:-translate-y-px hover:shadow-[4px_4px_0_var(--color-orange)] sm:text-[12px]"
                >
                    <span aria-hidden="true" className="grid h-6 w-6 place-items-center rounded-full bg-ink text-paper">
                        {on ? (
                            <svg width="10" height="10" viewBox="0 0 10 10" fill="currentColor">
                                <rect x="1.5" y="1" width="2.5" height="8" />
                                <rect x="6" y="1" width="2.5" height="8" />
                            </svg>
                        ) : (
                            <svg width="10" height="10" viewBox="0 0 10 10" fill="currentColor">
                                <path d="M2.5 1 9 5 2.5 9Z" />
                            </svg>
                        )}
                    </span>
                    {on ? "Pause" : "Play the song"}
                </button>
                {deck !== "idle" && (
                    <p className="t-label pointer-events-none tabular-nums" aria-hidden="true">
                        {mmss(at)}
                        {duration > 0 && ` / ${mmss(duration)}`}
                    </p>
                )}
            </div>
        </div>
    );
}
