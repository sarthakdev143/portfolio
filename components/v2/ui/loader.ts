// components/v2/ui/loader.ts
// The loader's driver. It runs twice over: once as an inline script printed into the
// server's HTML (Intro), so the counter moves from the first paint, before React; and
// from Intro's effect on a client-side visit, where no inline script runs. Either way it
// runs once per intro element and hands back the same state.
//
// It decides whether this load plays the film (not seen this session, no reduced motion,
// no data saving), stamps <html> (data-v2-load shows the loader; data-v2-film="playing"
// makes Stage wait for "v2:handoff"), starts the film loading, and drives the counter:
// min(the film's real progress, a minimum display of 1.6 s). At 100 it says so with a
// "v2:load" event on the intro element (state "done", or "fail" if the film can't load).
//
// It is serialized with toString(): it must close over nothing (no imports, no module
// constants) and use only globals.

export type Load = { state: "" | "done" | "fail" | "skip" | "stop"; ack: boolean };

export function boot(el: HTMLElement): Load | null {
    const host = el as HTMLElement & { _v2load?: Load | null };
    if (host._v2load !== undefined) return host._v2load;
    const d = document.documentElement;
    // The stamp is the truth for "this load plays": once the film is under way the session
    // says "seen", so a second look (a re-created element) must not ask the session again.
    let play = d.hasAttribute("data-v2-load");
    if (!play) {
        let seen = false;
        try {
            seen = sessionStorage.getItem("v2-film") === "1";
        } catch {}
        const conn = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
        const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        play = !seen && !reduce && !(conn && conn.saveData);
    }
    const v = el.querySelector("video");
    if (!play || !v) {
        host._v2load = null;
        return null;
    }
    try {
        sessionStorage.setItem("v2-film", "1");
    } catch {}
    d.setAttribute("data-v2-load", "");
    d.setAttribute("data-v2-film", "playing");
    const S: Load = { state: "", ack: false };
    host._v2load = S;

    const digits = el.querySelectorAll<HTMLElement>("[data-load-d]");
    const fill = el.querySelector<HTMLElement>("[data-load-fill]");
    let ready = false;
    let broken = false;
    v.addEventListener("canplaythrough", () => {
        ready = true;
    });
    // With <source> children a failed load says so on the last <source>, not the video.
    const sources = v.querySelectorAll("source");
    const lastSource = sources[sources.length - 1];
    if (lastSource)
        lastSource.addEventListener("error", () => {
            broken = true;
        });
    v.muted = true;
    // The film downloads once the page itself has loaded (its scripts, fonts and first
    // frame), not beside them: it isn't needed until the world is built, seconds later, and
    // on a slow connection its megabyte would hold back everything the first paint waits on.
    const bootAt = performance.now();
    let born = Infinity; // when the film's download began
    const start = () => {
        if (born !== Infinity || S.state) return;
        born = performance.now();
        v.preload = "auto";
        v.load();
    };
    if (document.readyState === "complete") start();
    else {
        window.addEventListener("load", start, { once: true });
        window.setTimeout(start, 3000); // a page whose load never comes doesn't keep the film waiting
    }

    let t0 = 0;
    let last = 0;
    let noSource = 0;
    let shown = 0;
    let txt = "000";
    const ease = (t: number) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);
    /** How much of the film is here, 0–1 (never 1 until it can play through). */
    const loaded = () => {
        if (ready) return 1;
        let f = 0;
        const dur = v.duration;
        if (dur > 0 && isFinite(dur) && v.buffered.length) f = v.buffered.end(v.buffered.length - 1) / dur;
        const step = [0, 0.12, 0.3, 0.6][v.readyState] || 0;
        return Math.min(0.96, Math.max(f, step));
    };
    const tick = (now: number) => {
        if (S.state || !el.isConnected) return;
        // The clock starts on the first frame drawn (a tab opened in the background waits).
        if (!t0) t0 = last = now;
        const dt = Math.min(0.1, (now - last) / 1000);
        last = now;
        if (!ready && v.readyState >= 4) ready = true;
        if (v.error) broken = true;
        // NETWORK_NO_SOURCE for a while: every source failed.
        if (v.networkState === 3) {
            if (!noSource) noSource = now;
            else if (now - noSource > 400) broken = true;
        } else noSource = 0;
        // A film that isn't coming in 9 s: the world goes on without it.
        if (!ready && !broken && now - born > 9000) {
            if (v.readyState >= 3) ready = true;
            else broken = true;
        }
        // The world is built while the loader shows (Stage stamps its progress on <html>), so
        // the film then plays with nothing heavy beside it. 20 s at most: then on regardless.
        const wr = d.getAttribute("data-v2-world");
        const world = d.hasAttribute("data-v2-ready") || now - bootAt > 20000 ? 1 : Math.min(0.99, parseFloat(wr || "0") || 0);
        const goal = Math.min(ease(Math.min(1, (now - t0) / 1600)), broken ? 1 : loaded(), world);
        shown += (goal - shown) * (1 - Math.exp(-dt * 8));
        if (goal >= 1 && shown > 0.996) shown = 1;
        const n = String(Math.floor(shown * 100)).padStart(3, "0");
        if (n !== txt) {
            for (let i = 0; i < 3; i++) if (digits[i] && n[i] !== txt[i]) digits[i].textContent = n[i];
            txt = n;
        }
        if (fill) fill.style.transform = "scaleX(" + shown.toFixed(4) + ")";
        if (shown >= 1) {
            S.state = broken ? "fail" : "done";
            el.dispatchEvent(new Event("v2:load"));
            return;
        }
        requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);

    // If the page's own script never takes over, don't hold the page behind the loader.
    window.setTimeout(() => {
        if (S.ack) return;
        S.state = "stop";
        d.removeAttribute("data-v2-load");
        d.removeAttribute("data-v2-film");
    }, 25000);
    return S;
}
