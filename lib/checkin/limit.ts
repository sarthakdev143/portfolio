// lib/checkin/limit.ts
// A best-effort brake on the visitor log: each address may sign it a few times in a
// window, so a script can't fill the Sheet. It lives in the function's memory, so it holds
// per server instance (a determined sender spread across instances gets through; the
// Vercel Firewall rule in docs/ops.md is the real gate). A refused sign-in still lets the
// visitor in: only its row is dropped.

const WINDOW_MS = 10 * 60 * 1000;
const MAX_PER_WINDOW = 5;
/** Addresses remembered at most (the oldest are forgotten first). */
const MAX_KEYS = 5000;

const seen = new Map<string, number[]>();

/** The sender's address as Vercel reports it (the first in x-forwarded-for), or null. */
export function clientAddress(headers: Headers): string | null {
    const fwd = headers.get("x-forwarded-for")?.split(",")[0].trim();
    return fwd || headers.get("x-real-ip") || null;
}

/** Whether this address may sign now; records the attempt when it may. */
export function allow(address: string | null, now = Date.now()): boolean {
    if (!address) return true; // no address (local, tests): nothing to key on
    const recent = (seen.get(address) ?? []).filter((t) => now - t < WINDOW_MS);
    if (recent.length >= MAX_PER_WINDOW) {
        seen.set(address, recent);
        return false;
    }
    recent.push(now);
    seen.delete(address); // re-insert: Map order is the forgetting order
    seen.set(address, recent);
    if (seen.size > MAX_KEYS) seen.delete(seen.keys().next().value as string);
    return true;
}

/** For tests. */
export function resetLimit() {
    seen.clear();
}
