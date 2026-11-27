// components/ocean/bus.ts
// How the page talks to the ocean: a tiny typed event channel, so a section can light a
// monument or launch a bottle without holding the engine.

export type OceanEvent =
    | { type: "job"; index: number | null }
    | { type: "jelly"; index: number | null }
    | { type: "bottle"; index: number | null }
    | { type: "launch" }
    | { type: "ready" }
    | { type: "splash"; x: number; y: number };

type Listener = (e: OceanEvent) => void;
const listeners = new Set<Listener>();

export const oceanBus = {
    emit(e: OceanEvent) {
        for (const l of listeners) l(e);
    },
    on(l: Listener) {
        listeners.add(l);
        return () => {
            listeners.delete(l);
        };
    },
};
