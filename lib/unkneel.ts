// lib/unkneel.ts
// Is Unkneel's game server up? It runs on my own PC behind a tunnel, and its fixed address,
// unkneel.pages.dev, answers /healthz with 200 "ok" while the server is up and 503 ("UNKNEEL
// is restarting") while the PC or the server is off (the unkneel repo, tools/public-link.mjs).

export const UNKNEEL_HEALTH = "https://unkneel.pages.dev/healthz";

/** "up", "down", or "unknown" when the check itself couldn't get an answer. */
export type ServerState = "up" | "down" | "unknown";

/** 7 s: the answer crosses the world (Vercel, Cloudflare, a tunnel, a PC in India) and is
 *  then kept for a minute, so only the first visitor in that minute waits for it. */
export async function checkUnkneel(fetcher: typeof fetch = fetch, timeoutMs = 7000): Promise<ServerState> {
    try {
        const res = await fetcher(UNKNEEL_HEALTH, { cache: "no-store", redirect: "manual", signal: AbortSignal.timeout(timeoutMs) });
        if (res.status === 200) return (await res.text()).trim() === "ok" ? "up" : "unknown";
        // The forwarding worker's own answer while the tunnel is gone; Cloudflare's while it can't reach it.
        if (res.status === 503 || res.status === 502 || res.status === 530) return "down";
        return "unknown";
    } catch {
        return "unknown";
    }
}
