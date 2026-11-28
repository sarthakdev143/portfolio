"use client";
// components/v2/ui/Passage.tsx
// This page's side of the passage between pages (ui/crossing.ts has the whole story).
//  - Leaving (pageswap, just before the browser takes its picture of this page): the words on
//    screen get their own layer so they can leave on their own; from a beat to its case study
//    the project's name gets one too, so it can hold and glide into the case title.
//  - Coming back to this page from the back/forward cache: those names are cleared, and the
//    words rise in again instead of simply being there.
//  - On the dive: the frame of a beat with a case study is fetched while that beat shows (so
//    its case page opens on a cached picture), and the plate shown after a return is cleared
//    once it has dissolved into the live world.
import { useEffect } from "react";

export default function Passage({ at }: { at: "dive" | "case" }) {
    useEffect(() => {
        const root = document.documentElement;
        const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        const named: HTMLElement[] = [];
        const name = (el: Element | null, n: string) => {
            if (!(el instanceof HTMLElement)) return;
            el.style.viewTransitionName = n;
            named.push(el);
        };
        const unname = () => {
            for (const el of named.splice(0)) el.style.viewTransitionName = "";
        };
        const onScreen = (el: Element) => {
            const r = el.getBoundingClientRect();
            return r.bottom > 0 && r.top < window.innerHeight;
        };
        const shownLayer = () =>
            at === "dive" ? document.querySelector<HTMLElement>(".v2-track .v2-layer[data-state='in']") : document.querySelector<HTMLElement>(".v2-case-layer");

        const onSwap = (e: PageSwapEvent) => {
            if (!e.viewTransition) return;
            // The arrival names are done with; only the leaving ones count now.
            delete root.dataset.v2Arrive;
            const layer = shownLayer();
            if (!layer || !onScreen(layer)) return;
            name(layer, "v2-words");
            if (at !== "dive") return;
            // A click from a beat to its own case study: the name holds and glides.
            const act = e.activation;
            const href = layer.closest<HTMLElement>(".v2-beat")?.dataset.href;
            const to = act?.entry.url ? new URL(act.entry.url) : null;
            if (act?.navigationType === "push" && href && to && to.origin === location.origin && to.pathname === href) {
                name(layer.querySelector(".v2-lead"), "v2-lead");
            }
        };

        /** The entrance again: the words wait below their masks for a frame, then rise. */
        const replay = (layer: HTMLElement | null) => {
            if (!layer || reduce) return;
            layer.removeAttribute("data-lead");
            layer.setAttribute("data-fresh", "");
            layer.dataset.state = "out";
            requestAnimationFrame(() =>
                requestAnimationFrame(() => {
                    layer.removeAttribute("data-fresh");
                    layer.dataset.state = "in";
                }),
            );
        };
        let arriveT = 0;
        const onShow = (e: PageTransitionEvent) => {
            if (!e.persisted) return;
            unname();
            if (at === "case") {
                root.dataset.v2Arrive = "";
                window.clearTimeout(arriveT);
                arriveT = window.setTimeout(() => delete root.dataset.v2Arrive, 3000);
            }
            replay(shownLayer());
        };
        const onReveal = (e: PageRevealEvent) => {
            // The last moment before the browser's picture of this page: no leftover names.
            unname();
            if (!("v2Arrive" in root.dataset)) return;
            const clear = () => delete root.dataset.v2Arrive;
            if (e.viewTransition) e.viewTransition.finished.then(clear, clear);
            else clear();
        };
        window.addEventListener("pageswap", onSwap);
        window.addEventListener("pageshow", onShow);
        window.addEventListener("pagereveal", onReveal);

        const cleanups: (() => void)[] = [];
        if (at === "dive") {
            // While a beat with a case study shows, fetch its frame (eager, though hidden): the
            // case page asks for the same URL and opens on it at once.
            const warm = (layer: Element) => {
                if (layer.getAttribute("data-state") !== "in") return;
                const slug = layer.closest<HTMLElement>(".v2-beat")?.dataset.href?.replace(/^\/work\//, "");
                const img = slug ? document.querySelector<HTMLImageElement>(`.v2-plate[data-for="${slug}"] img`) : null;
                if (img && img.loading !== "eager") img.loading = "eager";
            };
            const layers = new MutationObserver((records) => records.forEach((r) => warm(r.target as Element)));
            document.querySelectorAll(".v2-track .v2-layer").forEach((l) => layers.observe(l, { attributes: true, attributeFilter: ["data-state"] }));
            cleanups.push(() => layers.disconnect());

            // The plate after a return: once the world is live it dissolves (app/home.css);
            // then it's put away so nothing hidden stays composited over the canvas.
            if ("v2Return" in root.dataset) {
                let t = 0;
                const done = () => {
                    delete root.dataset.v2Return;
                    document.querySelectorAll(".v2-plate[data-on]").forEach((p) => p.removeAttribute("data-on"));
                };
                // The plate is that beat's frame: if the page didn't land on that beat after
                // all (Back without the old scroll restored), put it away now rather than
                // show one beat's picture over another's world.
                const landed = () => {
                    const s = document.getElementById(root.dataset.v2Return ?? "");
                    return !!s && window.scrollY >= s.offsetTop - 4 && window.scrollY < s.offsetTop + s.offsetHeight;
                };
                const verify = () => {
                    if ("v2Return" in root.dataset && !landed()) done();
                };
                if (!landed()) {
                    // The browser may restore the scroll only once the page has loaded.
                    let f = 0;
                    const later = () => (f = requestAnimationFrame(verify));
                    if (document.readyState === "complete") later();
                    else window.addEventListener("load", later, { once: true });
                    cleanups.push(() => {
                        window.removeEventListener("load", later);
                        cancelAnimationFrame(f);
                    });
                }
                const check = () => {
                    if (root.dataset.v2 !== "live" || t) return;
                    live.disconnect();
                    t = window.setTimeout(done, 1600);
                };
                const live = new MutationObserver(check);
                live.observe(root, { attributes: true, attributeFilter: ["data-v2"] });
                check();
                cleanups.push(() => {
                    live.disconnect();
                    window.clearTimeout(t);
                });
            }
        }

        return () => {
            window.removeEventListener("pageswap", onSwap);
            window.removeEventListener("pageshow", onShow);
            window.removeEventListener("pagereveal", onReveal);
            window.clearTimeout(arriveT);
            cleanups.forEach((c) => c());
            unname();
        };
    }, [at]);

    return null;
}
