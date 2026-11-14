// One WebGL context at a time. Browsers cap live contexts (and drop the oldest without
// asking), and a phone can't afford two, so every scene leases its context from one
// pool. Acquiring past the limit revokes the oldest holder, which falls back to its
// printed still.

export type LeasePool = {
    /** Take a lease. Re-acquiring a held id refreshes it (it becomes the newest) and
     *  replaces its revoke callback. */
    acquire(id: string, onRevoke: () => void): void;
    release(id: string): void;
    /** Ids holding a lease, oldest first. */
    active(): string[];
};

export function createLeasePool(max = 1): LeasePool {
    const held: { id: string; onRevoke: () => void }[] = [];

    return {
        acquire(id, onRevoke) {
            const i = held.findIndex((h) => h.id === id);
            if (i >= 0) held.splice(i, 1);
            held.push({ id, onRevoke });
            while (held.length > max) {
                // Off the list before its callback runs, so a release from inside it is a no-op.
                const oldest = held.shift()!;
                oldest.onRevoke();
            }
        },
        release(id) {
            const i = held.findIndex((h) => h.id === id);
            if (i >= 0) held.splice(i, 1);
        },
        active() {
            return held.map((h) => h.id);
        },
    };
}

/** The page's pool: every printed scene shares it. */
export const scenePool = createLeasePool(1);
