"use client";

import { useEffect, useRef, useState } from "react";
import Host from "@/components/host/Host";
import HostBubble from "@/components/host/HostBubble";
import { useRole } from "@/components/role/RoleProvider";
import { ENDING_LINES } from "@/lib/copy";

// The host at the end: sat with his laptop, saying the closing line written for the
// visitor's role (the explorer's until they pick one, which is also what the server
// renders). The line is typed once its bubble is in view, not while it's far below.
// Rendered as two grid items (bubble, figure) of the ending's scene.

export default function EndingHost() {
    const { role } = useRole();
    const bubbleRef = useRef<HTMLDivElement>(null);
    const [play, setPlay] = useState(false);

    useEffect(() => {
        const el = bubbleRef.current;
        if (!el) return;
        const io = new IntersectionObserver(
            ([entry]) => {
                if (!entry?.isIntersecting) return;
                setPlay(true);
                io.disconnect();
            },
            { threshold: 0.6 },
        );
        io.observe(el);
        return () => io.disconnect();
    }, []);

    return (
        <>
            <div ref={bubbleRef} className="ending-bubble">
                <HostBubble
                    text={ENDING_LINES[role ?? "explorer"]}
                    face="smile"
                    side="left"
                    // The tip lands just over his hair: about 0.4 × his height in from the
                    // left of the laptop pose, less the 6px the mirrored tip sits in by.
                    tailInset="calc(var(--host-h) * 0.4 - 6px)"
                    play={play}
                    // At the foot of the page: not among the first things fetched.
                    facesLoading="lazy"
                />
            </div>
            <div className="ending-figure">
                <Host pose="laptop" height="100%" sizes="(max-width: 639px) 140px, 220px" />
            </div>
        </>
    );
}
