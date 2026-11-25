import Lake from "@/components/world/Lake";
import Hud from "@/components/hud/Hud";
import { EightX, Flagship, Hero } from "@/components/home/Chapters";
import IndexList from "@/components/home/IndexList";
import Record from "@/components/home/Record";
import Contact from "@/components/home/Contact";
import SiteFooter from "@/components/SiteFooter";
import TerminalHost from "@/components/terminal/TerminalHost";
import { CHAPTERS, INDEX_PROJECTS, type ChapterId } from "@/components/world/chapters";
import { profilePageJsonLd, serializeJsonLd } from "@/lib/seo";

// One page, one day on a lake. The lake (a single WebGL2 shader, components/world) sits
// behind everything; each section below is a stretch of the day, in CHAPTERS order, and
// carries data-chapter so the lake knows where the reader is. Every word is in the HTML,
// so crawlers, screen readers and a visit without WebGL2 get the whole page.

const pad = (n: number) => String(n).padStart(2, "0");
const no = (id: ChapterId) => pad(CHAPTERS.findIndex((c) => c.id === id) + 1);
const total = pad(CHAPTERS.length);

export default function Home() {
    return (
        <>
            {/* This page is his profile (lib/seo); the layout's JSON-LD says who he is. */}
            <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(profilePageJsonLd()) }} />
            <Lake />
            <Hud />
            <main tabIndex={-1}>
                <Hero />
                <EightX />
                <Flagship slug="downbeat" />
                <Flagship slug="doomscroller" />
                <Flagship slug="oss-scout" />
                <section id="index" data-chapter="index" data-tone="dark" className="ch ch-flow">
                    <IndexList projects={INDEX_PROJECTS} no={no("index")} total={total} />
                </section>
                <section id="record" data-chapter="record" data-tone="dark" className="ch ch-flow">
                    <Record no={no("record")} total={total} />
                </section>
                <section id="contact" data-chapter="contact" data-tone="light" className="ch ch-flow ch-contact">
                    <Contact no={no("contact")} total={total} />
                    <SiteFooter />
                </section>
            </main>
            {/* The terminal easter egg: nothing on the page until ` or the footer's link. */}
            <TerminalHost />
        </>
    );
}
