// app/not-found.tsx
// Any address that isn't a page: the About page's water and type, one line, and the
// ways back.
import type { Metadata } from "next";
import { IBM_Plex_Mono, Instrument_Sans } from "next/font/google";
import { PageLink } from "@/components/v2/ui/PageLink";
import "./home.css";
import "./about/about.css";

const sans = Instrument_Sans({ subsets: ["latin"], axes: ["wdth"], variable: "--v2-sans" });
const mono = IBM_Plex_Mono({ subsets: ["latin"], weight: ["400", "500"], variable: "--v2-mono" });

export const metadata: Metadata = {
    title: "Not found · Sarthak Parulekar",
    robots: { index: false },
};

export default function NotFound() {
    return (
        <div className={`v2 v2-about ${sans.variable} ${mono.variable}`}>
            <header className="v2-about-head">
                <PageLink className="v2-mono v2-link" href="/">
                    ← Sarthak Parulekar
                </PageLink>
            </header>
            <main className="v2-about-main">
                <section aria-labelledby="nf-title">
                    <p className="v2-mono v2-about-kicker">404</p>
                    <h1 id="nf-title" className="v2-about-title">
                        Nothing down here.
                    </h1>
                    <p className="v2-about-lede">That page doesn&rsquo;t exist, or it moved. The dive starts from the surface.</p>
                    <p className="v2-about-links">
                        <PageLink href="/">Back to the dive →</PageLink>
                        <PageLink href="/about">About →</PageLink>
                    </p>
                </section>
            </main>
        </div>
    );
}
