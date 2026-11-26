// Tiny shared handle to the app's single Lenis smooth-scroll instance, so overlays
// (e.g. the check-in) can pause page scrolling while they're open, and the role switcher
// can hold the reader's place. Lenis hijacks the wheel, so `body { overflow: hidden }`
// alone does NOT stop the background, and a bare window.scrollTo would be undone by its
// next frame.

export type LenisLike = {
    stop: () => void;
    start: () => void;
    /** Re-measure the page (its scroll limit), e.g. after content changed height. */
    resize: () => void;
    scrollTo: (target: number, options?: { immediate?: boolean; force?: boolean; duration?: number }) => void;
    /** Lenis says "scroll" inside its own frame, as soon as it has moved the page:
     *  a frame before the browser's scroll event. */
    on: (event: "scroll", callback: () => void) => unknown;
    off: (event: "scroll", callback: () => void) => unknown;
};

let instance: LenisLike | null = null;

export const setLenis = (l: LenisLike | null) => {
    instance = l;
};

export const getLenis = () => instance;
