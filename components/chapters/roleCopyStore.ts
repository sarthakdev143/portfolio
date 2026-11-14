import { useSyncExternalStore } from "react";

// The other roles' chapter copy (lib/roleCopy), fetched once, when it's first needed:
// RoleProvider asks for it before it applies a role other than the explorer's (a
// switch, the check-in, a returning visitor's stored role), and on idle after the page
// has loaded, so a later switch is instant. The islands in RoleCopy.tsx read it here.

type RoleCopy = typeof import("@/lib/roleCopy");

let loaded: RoleCopy | null = null;
let pending: Promise<RoleCopy> | null = null;
const listeners = new Set<() => void>();

/** The copy, fetching it if it isn't here yet. Rejects only if the chunk can't load. */
export function loadRoleCopy(): Promise<RoleCopy> {
    if (loaded) return Promise.resolve(loaded);
    pending ??= import("@/lib/roleCopy").then(
        (m) => {
            loaded = m;
            listeners.forEach((l) => l());
            return m;
        },
        (e: unknown) => {
            pending = null; // let a later call try again
            throw e;
        },
    );
    return pending;
}

export function roleCopyLoaded(): boolean {
    return loaded !== null;
}

function subscribe(l: () => void) {
    listeners.add(l);
    return () => {
        listeners.delete(l);
    };
}

/** The copy once loaded (null before, and on the server). */
export function useRoleCopy(): RoleCopy | null {
    return useSyncExternalStore(
        subscribe,
        () => loaded,
        () => null,
    );
}
