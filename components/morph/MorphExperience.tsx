"use client";

// components/morph/MorphExperience.tsx
// The prototype: one swarm of particles behind the whole scroll. It spells the name,
// then becomes each project in turn; each scene gets a title, one line and one
// number, and nothing else. Detail lives on the /work pages.
import { useEffect, useRef, useState } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { SITE_CONFIG } from "@/lib/config";
import { prefersReducedMotion } from "@/components/print/useReducedMotion";
import type { Stage } from "./stage";
import "./morph.css";

type Stat = { to: number; prefix?: string; suffix?: string; text?: string; label: string };
type Scene = { id: string; name: string; line: string; stat: Stat; href: string };

const SCENES: Scene[] = [
    {
        id: "8x",
        name: "8x",
        line: "Hired out of a trial. Handed the whole support platform.",
        stat: { to: 273, label: "merged PRs in 23 days" },
        href: "/work/8x",
    },
    {
        id: "downbeat",
        name: "Downbeat",
        line: "Song in. Music video out. Nothing leaves your browser.",
        stat: { to: 3, prefix: "~", suffix: " s", label: "to find every beat" },
        href: "/work/downbeat",
    },
    {
        id: "oss-scout",
        name: "OSS-Scout",
        line: "Finds the bug. Proves the fix. Waits for my OK.",
        stat: { to: 0, text: "OWASP", label: "merged upstream" },
        href: "/work/oss-scout",
    },
    {
        id: "doomscroller",
        name: "Doomscroller",
        line: "A Shorts studio that runs itself.",
        stat: { to: 1100, suffix: "+", label: "automated tests" },
        href: "/work/doomscroller",
    },
];

const fmt = (n: number) => Math.round(n).toLocaleString("en-US");

/** Letters as their own boxes, so they can fly; the word stays whole for readers. */
function Letters({ text }: { text: string }) {
    return (
        <span aria-label={text} className="inline-block">
            {[...text].map((ch, i) => (
                <span key={i} aria-hidden="true" className="mx-char inline-block will-change-transform">
                    {ch === " " ? " " : ch}
                </span>
            ))}
        </span>
    );
}

export default function MorphExperience() {
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const rootRef = useRef<HTMLDivElement>(null);
    const cursorRef = useRef<HTMLDivElement>(null);
    const [active, setActive] = useState(0);

    useEffect(() => {
        const root = rootRef.current!;
        const canvas = canvasRef.current!;
        const reduced = prefersReducedMotion();
        gsap.registerPlugin(ScrollTrigger);
        let stage: Stage | null = null;
        let disposed = false;
        const ctx = gsap.context(() => {}, root);

        (async () => {
            await document.fonts.ready;
            const family = getComputedStyle(document.documentElement).getPropertyValue("--font-display").trim() || "sans-serif";
            await document.fonts.load(`900 100px ${family}`).catch(() => {});
            const { createStage, orderFromScenes, sceneForBounds } = await import("./stage");
            if (disposed) return;
            const snap = new URLSearchParams(window.location.search).has("snap");
            stage = createStage(canvas, { reducedMotion: reduced, fontFamily: family, snap });
            gsap.to(canvas, { opacity: 1, duration: 1.2, ease: "power2.out" });

            // The live DOM, every time: the scene sections are re-ordered for the
            // reader's role, so an array captured at mount goes stale — the bounds
            // would be built in the old order and the swarm would show the chapter
            // that *was* under the viewport.
            const sceneSections = (): HTMLElement[] => Array.from(root.querySelectorAll<HTMLElement>("[data-scene]"));

            // Scene i holds while its section is pinned; the swarm flies to i + 1
            // across the hand-over, from just before the next section arrives until it
            // has settled in.
            let bounds: number[] = [];
            let order: number[] = [];
            const measure = () => {
                const sections = sceneSections();
                // The order and the bounds are recomputed together, never one
                // without the other: the position in the sequence means nothing
                // without the shape that sits at it.
                const next = orderFromScenes(sections.map((s) => s.dataset.scene ?? ""));
                bounds = sections.slice(0, -1).map((s) => s.offsetTop + s.offsetHeight);
                const changed = next.length !== order.length || next.some((v, i) => v !== order[i]);
                order = next;
                stage?.setSceneOrder(next);
                // The order changed under the reader: hold their place in the new
                // sequence rather than flying through the old one.
                if (changed) stage?.snapTo(sceneForBounds(bounds, window.scrollY, window.innerHeight));
            };
            measure();
            ScrollTrigger.addEventListener("refresh", measure);
            const vh = () => window.innerHeight;
            ctx.add(() => {
                ScrollTrigger.create({
                    trigger: root,
                    start: "top top",
                    end: "bottom bottom",
                    onUpdate: () => {
                        const y = window.scrollY;
                        const p = sceneForBounds(bounds, y, vh());
                        stage?.setTarget(p);
                        setActive(Math.round(p));
                    },
                });

                if (reduced) return;

                // Each project: the name flies in letter by letter, the line and the
                // number follow, all leave upward before the swarm moves on.
                sceneSections().forEach((section) => {
                    if (!section.dataset.scene || section.dataset.scene === "hero" || section.dataset.scene === "close") return;
                    const chars = section.querySelectorAll(".mx-char");
                    const no = section.querySelector(".mx-no");
                    const line = section.querySelector(".mx-line");
                    const stat = section.querySelector(".mx-stat");
                    const num = section.querySelector<HTMLElement>(".mx-num");
                    const counter = { v: 0 };
                    const to = Number(num?.dataset.to ?? 0);
                    const tl = gsap.timeline({
                        scrollTrigger: { trigger: section, start: "top top", end: "bottom bottom", scrub: 0.8 },
                        defaults: { ease: "none" },
                    });
                    tl.fromTo(no, { x: -30, opacity: 0 }, { x: 0, opacity: 1, duration: 0.1 }, 0)
                        .fromTo(chars, { yPercent: 115, rotate: 12, opacity: 0 }, { yPercent: 0, rotate: 0, opacity: 1, stagger: 0.025, duration: 0.18, ease: "power3.out" }, 0)
                        .fromTo(line, { y: 50, opacity: 0, filter: "blur(10px)" }, { y: 0, opacity: 1, filter: "blur(0px)", duration: 0.14 }, 0.1)
                        .fromTo(stat, { y: 50, opacity: 0 }, { y: 0, opacity: 1, duration: 0.14 }, 0.16);
                    if (num && to > 0) {
                        tl.fromTo(counter, { v: 0 }, { v: to, duration: 0.3, ease: "power2.out", onUpdate: () => (num.textContent = fmt(counter.v)) }, 0.16);
                    }
                    tl.to(chars, { yPercent: -115, rotate: -10, opacity: 0, stagger: 0.02, duration: 0.14, ease: "power2.in" }, 0.8)
                        .to([no, line, stat], { y: -60, opacity: 0, filter: "blur(10px)", duration: 0.12 }, 0.8)
                        .set({}, {}, 1);
                });

                // The opening line: words rise in once, then the hero lets go as you scroll.
                const hero = root.querySelector<HTMLElement>("[data-scene='hero']")!;
                gsap.fromTo(hero.querySelectorAll(".mx-word"), { yPercent: 110, opacity: 0 }, { yPercent: 0, opacity: 1, stagger: 0.06, duration: 1.1, ease: "power4.out", delay: 0.6 });
                gsap.to(hero.querySelector(".mx-hero-copy"), {
                    y: -120,
                    opacity: 0,
                    ease: "none",
                    scrollTrigger: { trigger: hero, start: "top top", end: "bottom bottom", scrub: true },
                });

                // The close: the last words grow in.
                const close = root.querySelector<HTMLElement>("[data-scene='close']")!;
                gsap.fromTo(close.querySelectorAll(".mx-close-line"), { yPercent: 100, opacity: 0 }, {
                    yPercent: 0,
                    opacity: 1,
                    stagger: 0.12,
                    ease: "power3.out",
                    scrollTrigger: { trigger: close, start: "top 70%", end: "top 10%", scrub: 0.8 },
                });
            });
            ScrollTrigger.refresh();
        })();

        // A cursor that trails the pointer and swells over anything clickable.
        const cursor = cursorRef.current!;
        const fine = window.matchMedia("(pointer: fine)").matches && !reduced;
        const xTo = fine ? gsap.quickTo(cursor, "x", { duration: 0.35, ease: "power3" }) : null;
        const yTo = fine ? gsap.quickTo(cursor, "y", { duration: 0.35, ease: "power3" }) : null;
        const onMove = (e: PointerEvent) => {
            xTo?.(e.clientX);
            yTo?.(e.clientY);
            cursor.dataset.on = "1";
            const hot = (e.target as Element | null)?.closest("a, button");
            cursor.dataset.hot = hot ? "1" : "";
        };
        if (fine) {
            cursor.style.display = "block";
            window.addEventListener("pointermove", onMove, { passive: true });
        }

        return () => {
            disposed = true;
            window.removeEventListener("pointermove", onMove);
            ctx.revert();
            stage?.dispose();
        };
    }, []);

    return (
        <div ref={rootRef} className="mx-root relative">
            <canvas ref={canvasRef} aria-hidden="true" className="pointer-events-none fixed inset-0 z-0 h-svh w-full opacity-0" />
            <div ref={cursorRef} aria-hidden="true" className="mx-cursor" />

            {/* The running head */}
            <header className="fixed inset-x-0 top-0 z-30 mix-blend-multiply">
                <div className="wrap flex h-16 items-center justify-between">
                    <span className="t-label t-label-ink">{SITE_CONFIG.name}</span>
                    <a href={`mailto:${SITE_CONFIG.email}`} className="t-label t-label-ink link-rule">
                        Let&rsquo;s talk
                    </a>
                </div>
            </header>

            {/* Where you are */}
            <nav aria-label="Scenes" className="fixed right-5 top-1/2 z-30 hidden -translate-y-1/2 flex-col items-end gap-3 md:flex">
                {["Sarthak", ...SCENES.map((s) => s.name), "Hello"].map((label, i) => (
                    <span key={label} className="flex items-center gap-3">
                        <span className={`t-label transition-opacity duration-500 ${active === i ? "opacity-100" : "opacity-0"}`}>
                            {label === "8x" ? <span className="normal-case">8x</span> : label}
                        </span>
                        <span className={`block h-[2px] bg-ink transition-all duration-500 ${active === i ? "w-8" : "w-3 opacity-30"}`} />
                    </span>
                ))}
            </nav>

            {/* 0 · The name, in particles; one line under it */}
            <section data-scene="hero" className="relative z-10 h-[180vh]">
                <div className="sticky top-0 flex h-svh flex-col justify-end">
                    <div className="mx-hero-copy wrap flex flex-col gap-6 pb-[9vh] md:flex-row md:items-end md:justify-between">
                        <p className="t-label t-label-ink overflow-hidden">
                            <span className="mx-word inline-block">Full-stack &amp; AI engineer · Indore, India</span>
                        </p>
                        <h1 className="mx-tagline text-right max-md:text-left">
                            <span className="sr-only">{SITE_CONFIG.name}: </span>
                            <span className="block overflow-hidden pb-[0.06em]">
                                <span className="mx-word inline-block">I build things</span>
                            </span>
                            <span className="block overflow-hidden pb-[0.12em]">
                                <span className="mx-word inline-block">
                                    that <em className="t-accent">run themselves.</em>
                                </span>
                            </span>
                        </h1>
                    </div>
                    <div aria-hidden="true" className="mx-scroll-cue">
                        <span />
                    </div>
                </div>
            </section>

            {/* 1-4 · A project each */}
            {SCENES.map((s, i) => (
                <section key={s.id} data-scene={s.id} className="relative z-10 h-[260vh]">
                    <div className="sticky top-0 flex h-svh items-end md:items-center">
                        <div className="wrap w-full pb-[8vh] md:pb-0">
                            <div className="max-w-[min(46rem,52vw)] max-md:max-w-none">
                                <p className="mx-no t-label t-label-ink tabular-nums">
                                    {String(i + 1).padStart(2, "0")} / {String(SCENES.length).padStart(2, "0")}
                                </p>
                                <h2 className={`mx-title mt-3 overflow-hidden pb-[0.08em] ${s.name === "8x" ? "mx-keep" : ""}`}>
                                    <Letters text={s.name} />
                                </h2>
                                <p className="mx-line mt-5 max-w-[30ch]">
                                    {s.line}
                                </p>
                                <div className="mx-stat mt-8 flex items-end gap-4">
                                    <span className="mx-statnum tabular-nums">
                                        {s.stat.prefix}
                                        <span className="mx-num" data-to={s.stat.to}>
                                            {s.stat.text ?? fmt(s.stat.to)}
                                        </span>
                                        {s.stat.suffix}
                                    </span>
                                    <span className="t-label t-label-ink mb-2 max-w-[14ch]">{s.stat.label}</span>
                                </div>
                                <a href={s.href} className="mx-stat link-rule mt-8 inline-block text-[16px] font-semibold">
                                    The case study <span aria-hidden="true">→</span>
                                </a>
                            </div>
                        </div>
                    </div>
                </section>
            ))}

            {/* 5 · The close */}
            <section data-scene="close" className="relative z-10 flex min-h-[160vh] items-end">
                <div className="wrap w-full pb-[14vh]">
                    <h2 className="t-mega">
                        <span className="block overflow-hidden">
                            <span className="mx-close-line inline-block">Four startups in.</span>
                        </span>
                        <span className="block overflow-hidden pb-[0.1em]">
                            <span className="mx-close-line inline-block">
                                <em className="t-accent">Still shipping.</em>
                            </span>
                        </span>
                    </h2>
                    <div className="mt-12 flex flex-wrap items-center gap-4">
                        <a href={`mailto:${SITE_CONFIG.email}`} className="btn-ink">
                            Say hello <span aria-hidden="true">↗</span>
                        </a>
                        <a href={SITE_CONFIG.resumePath} className="btn-paper" download>
                            Resume (PDF)
                        </a>
                        <a href={SITE_CONFIG.socials.github} target="_blank" rel="noopener noreferrer" className="link-rule t-label t-label-ink ml-2">
                            GitHub
                        </a>
                        <a href={SITE_CONFIG.socials.linkedin} target="_blank" rel="noopener noreferrer" className="link-rule t-label t-label-ink">
                            LinkedIn
                        </a>
                    </div>
                </div>
            </section>
        </div>
    );
}
