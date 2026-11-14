// Can this browser print in 3D? The printed scenes need WebGL2 (three.js dropped
// WebGL1), so we ask for exactly that. No three.js here: this runs before deciding
// whether to fetch it at all.

/** True when `getContext("webgl2")` hands back a context. */
export function canUseWebGL(getContext: (id: "webgl2") => unknown): boolean {
    try {
        return getContext("webgl2") != null;
    } catch {
        return false;
    }
}

/** Device pixel ratio to draw at: at most 1.5, and 1.0 on phones (under 768px wide),
 *  where the halftone cell already hides the softness and the GPU is the bottleneck. */
export function pixelRatioFor(viewportWidth: number, devicePixelRatio: number): number {
    if (viewportWidth < 768) return 1;
    return Math.max(1, Math.min(devicePixelRatio || 1, 1.5));
}

let probed: boolean | null = null;

/** Asks a throwaway canvas once per page, then gives its context straight back, so the
 *  probe never counts against the one context the scenes share. */
export function browserCanUseWebGL(): boolean {
    if (probed !== null) return probed;
    if (typeof document === "undefined") return false;
    probed = canUseWebGL((id) => {
        const gl = document.createElement("canvas").getContext(id);
        gl?.getExtension("WEBGL_lose_context")?.loseContext();
        return gl;
    });
    return probed;
}
