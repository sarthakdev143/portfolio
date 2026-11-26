"use client";
// components/case/CaseMotion.tsx
// A case page's small motions. The cover's headline rises once the page is ready; each
// block of the article rises as it comes into view; the header steps aside while you
// read down and comes back the moment you scroll up.
import { useEffect } from "react";

export default function CaseMotion() {
    useEffect(() => {
        const root = document.documentElement;
        const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        const cover = document.querySelector(".case-cover");
        const t = window.setTimeout(() => cover?.setAttribute("data-in", ""), reduce ? 0 : 450);

        let io: IntersectionObserver | null = null;
        if (!reduce && "IntersectionObserver" in window) {
            root.dataset.reveal = "";
            io = new IntersectionObserver(
                (entries) => {
                    for (const e of entries) {
                        if (!e.isIntersecting) continue;
                        e.target.setAttribute("data-in", "");
                        io?.unobserve(e.target);
                    }
                },
                { rootMargin: "0px 0px -10% 0px" },
            );
            document.querySelectorAll(".case-reveal").forEach((b) => io?.observe(b));
        }

        let lastY = window.scrollY;
        const onScroll = () => {
            const y = window.scrollY;
            if (y > 140 && y > lastY + 3) root.dataset.hudAway = "";
            else if (y < lastY - 3 || y <= 140) delete root.dataset.hudAway;
            lastY = y;
        };
        window.addEventListener("scroll", onScroll, { passive: true });
        return () => {
            window.clearTimeout(t);
            io?.disconnect();
            window.removeEventListener("scroll", onScroll);
            delete root.dataset.reveal;
            delete root.dataset.hudAway;
        };
    }, []);
    return null;
}
