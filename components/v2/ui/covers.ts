// components/v2/ui/covers.ts
// The case studies that have a beat in the dive, and that beat's frame (rendered from the
// dive itself). The case page opens on it; the dive holds it as a plate while the world
// rebuilds after a return from that case, so the two pages share one picture.
export const COVERS: Partial<Record<string, string>> = {
    "oss-scout": "/work/oss-scout-cover.webp",
    doomscroller: "/work/doomscroller-cover.webp",
    unkneel: "/work/unkneel-cover.webp",
};

/** The same image props on both pages: the same URL, so the second page finds it cached. */
export const COVER_SIZES = "100vw";
