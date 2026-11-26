"use client";
// components/dive/Header.tsx
// A quiet header: the name, and the four places people actually go. It steps aside while
// you read down and comes back the moment you scroll up.
import { useEffect, useState } from "react";
import { SITE_CONFIG } from "@/lib/config";
import { track } from "@/lib/track";

export default function Header() {
    const [away, setAway] = useState(false);
    useEffect(() => {
        let last = window.scrollY;
        const on = () => {
            const y = window.scrollY;
            if (y > 160 && y > last + 4) setAway(true);
            else if (y < last - 4 || y <= 160) setAway(false);
            last = y;
        };
        window.addEventListener("scroll", on, { passive: true });
        return () => window.removeEventListener("scroll", on);
    }, []);
    return (
        <header className="dv-header" data-away={away || undefined}>
            <a href="#top" className="dv-mark">
                Sarthak Parulekar
            </a>
            <nav aria-label="Sections" className="dv-nav">
                <a href="#projects">Projects</a>
                <a href="#experience">Experience</a>
                <a href="#contact">Contact</a>
                <a href={SITE_CONFIG.resumePath} className="dv-resume" onClick={() => track("resume_click", { from: "header" })}>
                    Résumé
                </a>
            </nav>
        </header>
    );
}
