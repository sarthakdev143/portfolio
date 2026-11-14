// Tiny shared handle to the app's single Lenis smooth-scroll instance, so overlays
// (e.g. the check-in) can pause page scrolling while they're open, and the role switcher
// can hold the reader's place. Lenis hijacks the wheel, so `body { overflow: hidden }`
// alone does NOT stop the background, and a bare window.scrollTo would be undone by its
// next frame.

type LenisLike = {
    stop: () => void;
    start: () => void;
    /** Re-measure the page (its scroll limit), e.g. after content changed height. */
    resize: () => void;
    scrollTo: (target: number, options?: { immediate?: boolean; force?: boolean }) => void;
};

let instance: LenisLike | null = null;

export const setLenis = (l: LenisLike | null) => {
    instance = l;
};

export const getLenis = () => instance;
