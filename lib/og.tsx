// lib/og.tsx
// The preview card every page shares (app/opengraph-image.tsx, and one per case study
// under app/work/[slug]): a still from under the water, the page's word standing at the
// surface over its own reflection, the way the site looks. Rendered by next/og at build time, so a preview can
// never 404 or drift out of sync with the copy the way a static PNG would.
import { ImageResponse } from "next/og";
import { SITE_CONFIG } from "@/lib/config";

export const OG_SIZE = { width: 1200, height: 630 };
export const OG_CONTENT_TYPE = "image/png";

const INK = "#eef7f9";
const DIM = "rgba(226, 240, 244, 0.7)";
const AQUA = "#7ff3de";
const HORIZON = 372;

const NAME = SITE_CONFIG.name.toUpperCase();
const ROLE = "FULL-STACK & AI ENGINEER";
const URL_TEXT = SITE_CONFIG.url.replace(/^https?:\/\//, "").toUpperCase();

type Font = { name: string; data: ArrayBuffer; weight: 300 | 500 | 800; style: "normal" };

// A fixed, generic glyph set for every face. Deliberately not the strings above: the
// subset request goes to Google, and it shouldn't carry the site owner's name or URL.
const GLYPHS = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789 .,:;&-/'’!?()+·—–";

/**
 * A static, subset TTF instance from Google Fonts (Satori can't read woff2 or variable
 * fonts). Any failure returns null and the image falls back to the default face, so a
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

async function loadFonts(): Promise<Font[]> {
    const [display, body, mono] = await Promise.all([
        googleFont("Archivo:wdth,wght@62,800"),
        googleFont("Archivo:wght@300"),
        googleFont("Geist+Mono:wght@500"),
    ]);
    const fonts: Font[] = [];
    if (display) fonts.push({ name: "Archivo Display", data: display, weight: 800, style: "normal" });
    if (body) fonts.push({ name: "Archivo", data: body, weight: 300, style: "normal" });
    if (mono) fonts.push({ name: "Geist Mono", data: mono, weight: 500, style: "normal" });
    return fonts;
}

export type LakeCardText = {
    /** The word standing on the horizon. */
    word: string;
    /** One sentence under it. */
    line: string;
    /** The proof, set in the HUD's mono. */
    proof: string;
};

/** The site's preview card (1200x630): the lake at dawn, a standing word, one line, one proof. */
export async function lakeCard({ word, line, proof }: LakeCardText) {
    const fonts = await loadFonts();
    const mono = { fontFamily: "Geist Mono", fontWeight: 500, fontSize: 17, letterSpacing: 2.5, color: INK } as const;
    // Sized for Archivo at normal width (the subset API may not serve the condensed cut),
    // so the word always fits the card's 1072 px measure.
    const size = Math.min(200, Math.floor(1000 / (Math.max(4, word.length) * 0.72)));
    const wordStyle = {
        fontFamily: "Archivo Display",
        fontWeight: 800,
        fontSize: size,
        lineHeight: 1,
        letterSpacing: Math.round(size * 0.06),
        color: "#d7f3f2",
    } as const;

    return new ImageResponse(
        (
            <div
                style={{
                    width: "100%",
                    height: "100%",
                    display: "flex",
                    position: "relative",
                    background: `linear-gradient(180deg, #2a86a6 0%, #15607e 30%, #0d4560 ${(HORIZON / 630) * 100}%, #0a3248 ${(HORIZON / 630) * 100 + 0.4}%, #051a28 78%, #020a11 100%)`,
                }}
            >
                {/* The word, standing on the horizon */}
                <div style={{ position: "absolute", left: 0, right: 0, top: HORIZON - size * 0.86, display: "flex", justifyContent: "center" }}>
                    <span style={wordStyle}>{word}</span>
                </div>
                {/* Its reflection, fainter, broken by the water */}
                <div
                    style={{
                        position: "absolute",
                        left: 0,
                        right: 0,
                        top: HORIZON - size * 0.14,
                        display: "flex",
                        justifyContent: "center",
                        transform: "scaleY(-1)",
                        opacity: 0.18,
                    }}
                >
                    <span style={wordStyle}>{word}</span>
                </div>
                {/* Mist on the horizon line */}
                <div
                    style={{
                        position: "absolute",
                        left: 0,
                        right: 0,
                        top: HORIZON - 60,
                        height: 90,
                        display: "flex",
                        background: "linear-gradient(180deg, rgba(127,243,222,0) 0%, rgba(127,243,222,0.16) 55%, rgba(127,243,222,0) 100%)",
                    }}
                />

                {/* The HUD */}
                <div style={{ position: "absolute", left: 64, right: 64, top: 52, display: "flex", justifyContent: "space-between" }}>
                    <span style={mono}>{NAME}</span>
                    <span style={{ ...mono, color: DIM }}>{ROLE}</span>
                </div>
                <div style={{ position: "absolute", left: 64, right: 64, bottom: 54, display: "flex", justifyContent: "space-between", alignItems: "flex-end" }}>
                    <div style={{ display: "flex", flexDirection: "column", gap: 14, maxWidth: 760 }}>
                        <span style={{ fontFamily: "Archivo", fontWeight: 300, fontSize: 40, lineHeight: 1.08, letterSpacing: -0.6, color: INK }}>{line}</span>
                        <span style={{ ...mono, display: "flex", alignItems: "center", gap: 12 }}>
                            <span style={{ display: "flex", width: 14, height: 14, position: "relative" }}>
                                <span style={{ position: "absolute", left: 6, top: 0, width: 1.5, height: 14, background: AQUA }} />
                                <span style={{ position: "absolute", left: 0, top: 6, width: 14, height: 1.5, background: AQUA }} />
                            </span>
                            {proof.toUpperCase()}
                        </span>
                    </div>
                    <span style={{ ...mono, fontSize: 15, color: DIM }}>{URL_TEXT}</span>
                </div>
            </div>
        ),
        // An empty array would bypass next/og's default face; pass undefined instead.
        { ...OG_SIZE, fonts: fonts.length > 0 ? fonts : undefined },
    );
}
