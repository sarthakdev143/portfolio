// components/world/scramble.ts
// HUD text that decodes into place: characters resolve left to right out of noise.

const GLYPHS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789/+-_#";

/** The text partway through decoding (0 → all noise, 1 → the text). Spaces stay put. */
export function scrambleFrame(text: string, t: number, seed = 0): string {
    const n = text.length;
    const settled = Math.floor(Math.max(0, Math.min(1, t)) * (n + 3)) - 3;
    let out = "";
    for (let i = 0; i < n; i++) {
        const ch = text[i];
        if (ch === " " || i <= settled) out += ch;
        else out += GLYPHS[(i * 7 + seed * 13 + Math.floor(t * 40)) % GLYPHS.length];
    }
    return out;
}

/** An element's own markup before any decoding touched it (brand-cased spans and all). */
const originals = new WeakMap<HTMLElement, string>();

/** Decode `text` into `el` over `ms`, then put its own markup back. Returns a cancel function. */
export function scrambleInto(el: HTMLElement, text: string, ms = 520): () => void {
    if (!originals.has(el) && el.children.length) originals.set(el, el.innerHTML);
    const settle = () => {
        const html = originals.get(el);
        if (html !== undefined) el.innerHTML = html;
        else el.textContent = text;
    };
    if (typeof window === "undefined" || window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) {
        settle();
        return () => undefined;
    }
    const start = performance.now();
    const seed = Math.floor(Math.random() * 97);
    let raf = 0;
    const step = (now: number) => {
        const t = (now - start) / ms;
        if (t >= 1) {
            settle();
            return;
        }
        el.textContent = scrambleFrame(text, t, seed);
        raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => {
        cancelAnimationFrame(raf);
        settle();
    };
}
