// components/v2/ui/crossing.ts
// The passage between pages. Every move between the dive, a case study and /about is a
// full page load, so the browser plays one cross-document view transition between them
// (@view-transition in app/home.css): the old page dissolves into the new one. On top of
// that dissolve, a few things move on their own (named in Passage.tsx and app/home.css):
//  - the words that were showing leave (rise and blur out), as a beat's words do on the dive;
//  - from a beat to its case study, the project's name ("OSS-Scout.") holds on screen and
//    glides into the case title, whose second line rises in;
//  - back from a case study, the dive shows that beat's frame (the case cover is that frame)
//    as a plate until the world is live under it, then the plate dissolves into it.
//
// The two boot functions below run as inline scripts while the HTML is parsed, before the
// first frame, so the transition sees their work. They are serialized with toString(): they
// must close over nothing (no imports, no module constants) and use only globals.

type Activation = { navigationType?: string; from?: { url?: string | null } | null } | null | undefined;

/** The dive, right after the plates' markup: back from a case study whose beat this load
 *  lands on (its link back, /#oss-scout, or Back), show that beat's frame as a plate. */
export function plateBoot(): void {
    try {
        const act = (window as unknown as { navigation?: { activation?: Activation } }).navigation?.activation;
        let type = act?.navigationType || "";
        if (!type) {
            const entry = performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming | undefined;
            type = entry ? entry.type : "";
        }
        // A reload keeps the old scroll, not the hash: no telling which beat it lands on.
        if (type === "reload") return;
        const back = type === "traverse" || type === "back_forward";
        let from = "";
        if (act?.from?.url) from = new URL(act.from.url).pathname;
        else if (!back && document.referrer) {
            const r = new URL(document.referrer);
            if (r.origin === location.origin) from = r.pathname;
        }
        const m = /^\/work\/([^/]+)\/?$/.exec(from);
        if (!m) return;
        // Back lands where the visitor left the dive (that case's beat); a link lands on its hash.
        if (!back && location.hash !== "#" + m[1]) return;
        const plate = document.querySelector('.v2-plate[data-for="' + m[1] + '"]');
        if (!plate) return;
        plate.setAttribute("data-on", "");
        document.documentElement.setAttribute("data-v2-return", m[1]);
    } catch {}
}

/** A case page, right after its cover: the title starts rising from the first frame (not
 *  after hydration), and during an arrival transition the title is its own layer. Arriving
 *  from the dive by a click (its "Case study" link or the object itself), the name holds. */
export function arriveBoot(): void {
    try {
        const d = document.documentElement;
        const layer = document.querySelector<HTMLElement>(".v2-case-layer");
        const act = (window as unknown as { navigation?: { activation?: Activation } }).navigation?.activation;
        const fromDive = !!(act && act.navigationType === "push" && act.from?.url && new URL(act.from.url).pathname === "/");
        d.setAttribute("data-v2-arrive", "");
        const clear = () => d.removeAttribute("data-v2-arrive");
        window.addEventListener(
            "pagereveal",
            (e) => {
                const vt = e.viewTransition;
                if (!vt) return clear();
                if (fromDive && layer) layer.setAttribute("data-lead", "");
                vt.finished.then(clear, clear);
            },
            { once: true },
        );
        // Browsers without the reveal event have no transition to wait for.
        window.setTimeout(clear, 3000);
        if (!layer) return;
        // Two frames: the waiting state must paint before the entrance starts.
        requestAnimationFrame(() =>
            requestAnimationFrame(() => {
                layer.removeAttribute("data-fresh");
                layer.setAttribute("data-state", "in");
            }),
        );
    } catch {}
}

export const PLATE_BOOT = `(${plateBoot.toString()})()`;
export const ARRIVE_BOOT = `(${arriveBoot.toString()})()`;
