"use client";
// components/v2/ui/ServerStatus.tsx
// Whether Unkneel's game server is up (it runs on my PC): a lit dot and "Server online", or
// "Server offline" while the PC is off. It goes at the end of a row of links, so appearing
// late moves nothing. Asked once per page load (/api/unkneel; the CDN answers for a minute),
// and it says nothing until it knows, or if it can't find out.
import { useEffect, useState } from "react";

type Known = "up" | "down";
let asked: Promise<Known | null> | null = null; // one request per page, however many rows show it

function ask(): Promise<Known | null> {
    asked ??= fetch("/api/unkneel")
        .then((r) => (r.ok ? (r.json() as Promise<{ state?: string }>) : null))
        .then((j) => (j?.state === "up" || j?.state === "down" ? j.state : null))
        .catch(() => null);
    return asked;
}

export function ServerStatus() {
    const [state, setState] = useState<Known | null>(null);
    useEffect(() => {
        let on = true;
        void ask().then((s) => {
            if (on) setState(s);
        });
        return () => {
            on = false;
        };
    }, []);
    if (!state) return null;
    const up = state === "up";
    return (
        <span
            className="v2-mono v2-live"
            data-up={up ? "" : undefined}
            title={up ? "The game server is up: you can join a match now." : "The game server runs on my own PC, which is off right now. Try again later."}
        >
            <i aria-hidden="true" />
            {up ? "Server online" : "Server offline"}
        </span>
    );
}
