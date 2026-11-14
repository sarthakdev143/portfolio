// A promise that can't hang forever. Used where something the page waits on (a lazy
// chunk behind a scroll lock) must give way to a fallback rather than strand the visitor.

/** Settles as `p` does, or rejects once `ms` have passed, whichever comes first. */
export function withTimeout<T>(p: Promise<T>, ms: number): Promise<T> {
    return new Promise<T>((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error(`Timed out after ${ms} ms`)), ms);
        p.then(
            (v) => {
                clearTimeout(timer);
                resolve(v);
            },
            (e: unknown) => {
                clearTimeout(timer);
                reject(e);
            },
        );
    });
}

/** What `load` gives, or `fallback` if it fails or hasn't come within `ms`. Never rejects. */
export function loadOr<T>(load: () => Promise<T>, fallback: T, ms: number): Promise<T> {
    let p: Promise<T>;
    try {
        p = load();
    } catch {
        return Promise.resolve(fallback);
    }
    return withTimeout(p, ms).catch(() => fallback);
}
