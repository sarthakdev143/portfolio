// app/opengraph-image.tsx
// Generated at build time by Next's file convention, so the social preview can
// never 404 or drift out of sync with SITE_CONFIG the way a static PNG would.
import { ImageResponse } from "next/og";
import { SITE_CONFIG } from "@/lib/config";

export const alt = `${SITE_CONFIG.name}: I build things that run themselves.`;
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

const PAPER = "#f8ecdf";
const INK = "#171514";
const BLUE = "#2a3cc0";
const ORANGE = "#ff5b2e";
const MUTED = "#6f655c";

// What the image prints.
const LINE_1 = "I BUILD THINGS THAT";
const LINE_2 = "run themselves.";
const NAME = SITE_CONFIG.name.toUpperCase();
const ROLE = "FULL-STACK & AI ENGINEER";
const PROOF = "Four startups in, still shipping.";
const URL_TEXT = SITE_CONFIG.url.replace(/^https?:\/\//, "").toUpperCase();

type Font = { name: string; data: ArrayBuffer; weight: 400 | 600 | 900; style: "normal" | "italic" };

// A fixed, generic glyph set for every face. Deliberately not the strings above: the
// subset request goes to Google, and it shouldn't carry the site owner's name or URL.
const GLYPHS = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789 .,:;&-/'’!?()";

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
    const [display, body, serif, mono] = await Promise.all([
        googleFont("Archivo:wdth,wght@68,900"),
        googleFont("Archivo:wght@400"),
        googleFont("Instrument+Serif:ital@1"),
        googleFont("JetBrains+Mono:wght@600"),
    ]);
    const fonts: Font[] = [];
    if (display) fonts.push({ name: "Archivo Display", data: display, weight: 900, style: "normal" });
    if (body) fonts.push({ name: "Archivo", data: body, weight: 400, style: "normal" });
    if (serif) fonts.push({ name: "Instrument Serif", data: serif, weight: 400, style: "italic" });
    if (mono) fonts.push({ name: "JetBrains Mono", data: mono, weight: 600, style: "normal" });
    return fonts;
}

function Registration({ size: s }: { size: number }) {
    return (
        <svg width={s} height={s} viewBox="0 0 24 24" fill="none" stroke={INK} strokeWidth={1.4}>
            <circle cx="12" cy="12" r="6.5" />
            <circle cx="12" cy="12" r="2.6" fill={INK} stroke="none" />
            <path d="M12 0v24M0 12h24" />
        </svg>
    );
}

export default async function Image() {
    const fonts = await loadFonts();
    const mono = { fontFamily: "JetBrains Mono", fontWeight: 600, fontSize: 20, letterSpacing: 3, color: INK };

    return new ImageResponse(
        (
            <div
                style={{
                    width: "100%",
                    height: "100%",
                    display: "flex",
                    flexDirection: "column",
                    justifyContent: "space-between",
                    background: PAPER,
                    padding: "56px 72px 60px",
                    position: "relative",
                }}
            >
                {/* Running head */}
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                    <div style={{ display: "flex", alignItems: "center", gap: 18 }}>
                        <div style={{ width: 14, height: 14, borderRadius: 7, background: ORANGE }} />
                        <span style={mono}>{NAME}</span>
                    </div>
                    <span style={{ ...mono, color: MUTED }}>{ROLE}</span>
                </div>

                {/* Headline */}
                <div style={{ display: "flex", flexDirection: "column", marginTop: 8 }}>
                    <span
                        style={{
                            fontFamily: "Archivo Display",
                            fontWeight: 900,
                            fontSize: 128,
                            lineHeight: 0.9,
                            letterSpacing: -3,
                            color: INK,
                        }}
                    >
                        {LINE_1}
                    </span>
                    <span
                        style={{
                            fontFamily: "Instrument Serif",
                            fontStyle: "italic",
                            fontWeight: 400,
                            fontSize: 146,
                            lineHeight: 1,
                            letterSpacing: -2,
                            color: BLUE,
                        }}
                    >
                        {LINE_2}
                    </span>
                </div>

                {/* Proof line and imprint */}
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end" }}>
                    <div
                        style={{
                            display: "flex",
                            alignItems: "center",
                            padding: "16px 24px",
                            border: `3px solid ${INK}`,
                            borderRadius: 999,
                            background: "#fffaf3",
                            boxShadow: `8px 8px 0 ${ORANGE}`,
                            fontFamily: "Archivo",
                            fontSize: 30,
                            color: INK,
                        }}
                    >
                        {PROOF}
                    </div>
                    <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
                        <span style={{ ...mono, fontSize: 18, color: MUTED }}>{URL_TEXT}</span>
                        <Registration size={30} />
                    </div>
                </div>
            </div>
        ),
        // An empty array would bypass next/og's default face; pass undefined instead.
        { ...size, fonts: fonts.length > 0 ? fonts : undefined },
    );
}
