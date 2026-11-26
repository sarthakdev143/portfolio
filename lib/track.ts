// lib/track.ts
// One line to count something worth knowing (did they dive, play, write?). Goes to
// Google Analytics when it has loaded (components/Analytics); otherwise it's a no-op.

type Gtag = (cmd: "event", name: string, params?: Record<string, string | number | boolean>) => void;

export function track(name: string, params?: Record<string, string | number | boolean>) {
    if (typeof window === "undefined") return;
    const g = (window as unknown as { gtag?: Gtag }).gtag;
    if (typeof g === "function") g("event", name, params);
}
