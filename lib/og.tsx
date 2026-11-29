// lib/og.tsx
// The preview card every page shares (app/opengraph-image.tsx, and one per case study
// under app/work/[slug]): a frame of the dive itself, the beat that page belongs to, with
// the site's own type over it, the way the site reads: a dim lead-in, the bright line, the
// proof in gold mono. The frames are captured from the live site with every word hidden
// (.github/workflows/og-frames.yml → public/og/beat-<k>.jpg). Rendered by next/og at build
// time, so a card can never 404 or drift out of sync with the copy.
import { readFile } from "node:fs/promises";
import path from "node:path";
import { ImageResponse } from "next/og";
import { SITE_CONFIG } from "@/lib/config";

export const OG_SIZE = { width: 1200, height: 630 };
export const OG_CONTENT_TYPE = "image/png";

const INK = "#eaf2ef";
const DIM = "#b2c6c7";
const GOLD = "#ffc476";
const SHADE = "3, 14, 18";

const NAME = SITE_CONFIG.name.toUpperCase();
const ROLE = "FULL-STACK & AI ENGINEER";
const URL_TEXT = SITE_CONFIG.url.replace(/^https?:\/\//, "").toUpperCase();

type Font = { name: string; data: ArrayBuffer; weight: 500; style: "normal" };

const GLYPHS = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789 .,:;&-/'’!?()+·—–★";

/**
 * A static, subset TTF instance from Google Fonts (Satori can't read woff2 or variable
 * fonts). Any failure returns null and the card falls back to the default face, so a
 * network blip can never fail the build.
 */
async function googleFont(family: string): Promise<ArrayBuffer | null> {
    try {
        const cssUrl = `https://fonts.googleapis.com/css2?family=${family}&text=${encodeURIComponent(GLYPHS)}`;
        const css = await (await fetch(cssUrl)).text();
        const src = css.match(/src: url\((.+?)\) format\('(?:opentype|truetype)'\)/)?.[1];
        if (!src) return null;
        const res = await fetch(src);
        return res.ok ? await res.arrayBuffer() : null;
    } catch {
        return null;
    }
}

/** The site's faces: Instrument Sans for the words, IBM Plex Mono for the labels. */
async function loadFonts(): Promise<Font[]> {
    const [sans, mono] = await Promise.all([googleFont("Instrument+Sans:wght@500"), googleFont("IBM+Plex+Mono:wght@500")]);
    const fonts: Font[] = [];
    if (sans) fonts.push({ name: "Instrument Sans", data: sans, weight: 500, style: "normal" });
    if (mono) fonts.push({ name: "IBM Plex Mono", data: mono, weight: 500, style: "normal" });
    return fonts;
}

/** A frame of the dive as a data URL (null if it's missing: the card falls back to the water). */
async function frame(beat: number): Promise<string | null> {
    try {
        const jpg = await readFile(path.join(process.cwd(), "public", "og", `beat-${beat}.jpg`));
        return `data:image/jpeg;base64,${jpg.toString("base64")}`;
    } catch {
        return null;
    }
}

export type SeaCardText = {
    /** Which beat of the dive is behind it (0 the surface … 7 the seabed). */
    beat: number;
    /** The dim lead-in ("OSS-Scout."), and the bright line under it. */
    lead: string;
    line: string;
    /** The proof, in gold mono. */
    proof: string;
};

export async function seaCard({ beat, lead, line, proof }: SeaCardText) {
    const [fonts, bg] = await Promise.all([loadFonts(), frame(beat)]);
    const mono = { fontFamily: "IBM Plex Mono", fontWeight: 500, fontSize: 15, letterSpacing: 2.2, color: INK } as const;
    const words = { fontFamily: "Instrument Sans", fontWeight: 500, fontSize: 58, lineHeight: 1.04, letterSpacing: -1.6 } as const;

    return new ImageResponse(
        (
            <div style={{ width: "100%", height: "100%", display: "flex", position: "relative", background: "#0a2830" }}>
                {bg && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={bg} alt="" width={1200} height={630} style={{ position: "absolute", left: 0, top: 0, width: 1200, height: 630, objectFit: "cover" }} />
                )}
                {/* The shade the site lays under its words: deepest at the lower left. */}
                <div
                    style={{
                        position: "absolute",
                        inset: 0,
                        display: "flex",
                        background: `linear-gradient(90deg, rgba(${SHADE},0.86) 0%, rgba(${SHADE},0.62) 38%, rgba(${SHADE},0.12) 68%, rgba(${SHADE},0) 100%)`,
                    }}
                />
                <div
                    style={{
                        position: "absolute",
                        left: 0,
                        right: 0,
                        top: 0,
                        height: 140,
                        display: "flex",
                        background: `linear-gradient(180deg, rgba(${SHADE},0.6), rgba(${SHADE},0))`,
                    }}
                />

                <div style={{ position: "absolute", left: 64, right: 64, top: 50, display: "flex", justifyContent: "space-between" }}>
                    <span style={mono}>{NAME}</span>
                    <span style={{ ...mono, color: DIM }}>{ROLE}</span>
                </div>

                <div style={{ position: "absolute", left: 64, right: 64, bottom: 58, display: "flex", justifyContent: "space-between", alignItems: "flex-end" }}>
                    <div style={{ display: "flex", flexDirection: "column", maxWidth: 680 }}>
                        <span style={{ ...words, color: DIM }}>{lead}</span>
                        <span style={{ ...words, color: INK, marginTop: 2 }}>{line}</span>
                        <span style={{ ...mono, color: GOLD, fontSize: 16, marginTop: 26, display: "flex", alignItems: "center", gap: 12 }}>
                            <span style={{ display: "flex", width: 7, height: 7, borderRadius: 7, background: GOLD }} />
                            {proof.toUpperCase()}
                        </span>
                    </div>
                    <span style={{ ...mono, fontSize: 13, color: DIM }}>{URL_TEXT}</span>
                </div>
            </div>
        ),
        // An empty array would bypass next/og's default face; pass undefined instead.
        { ...OG_SIZE, fonts: fonts.length > 0 ? fonts : undefined },
    );
}
