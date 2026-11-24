"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useState, type ComponentType } from "react";
import { endLazyLayoutWhenIdle } from "@/components/chapters/lazyLayout";
import CheckInPrefetch from "@/components/checkin/CheckInPrefetch";
import { useRole } from "@/components/role/RoleProvider";
import { loadOr } from "@/lib/timeout";
import Opening from "./Opening";

// The opening, and the check-in that follows it. A client island so the page itself
// stays a server component (it can't hand a function to <Opening>).
//
// The check-in opens once the opening is done, for anyone not yet admitted, and stays
// up through its own thank-you after admitting them, until it closes. The page stays
// scrollable throughout: the check-in is offered, not imposed. A returning visitor
// (stored in this browser) is admitted by RoleProvider and never sees it.

// Its code loads only for a first-time visitor: warmed once the page has loaded, or
// fetched on the spot if the opening finishes first. If it can't load at all (offline,
// or a deploy mid-visit), or hasn't arrived within CHECKIN_LOAD_MS of being needed (a
// request that hangs and never fails), it closes cleanly instead of hanging.
const CHECKIN_LOAD_MS = 8000;
type CheckInProps = { onCheckedIn: () => void; onClose: () => void };
const loadCheckIn = () => import("@/components/checkin/CheckIn");
const CheckIn = dynamic(
    () => loadOr<{ default: ComponentType<CheckInProps> }>(loadCheckIn, { default: CheckInUnavailable }, CHECKIN_LOAD_MS),
    { ssr: false },
);

function CheckInUnavailable({ onClose }: CheckInProps) {
    useEffect(onClose, [onClose]);
    return null;
}

/** After the page has loaded, wait this long (the opening is still playing) before
 *  fetching the check-in's code and pictures, so they never compete with the opening. */
const WARM_AFTER_LOAD_MS = 1200;

export default function OpeningFlow() {
    const { admitted } = useRole();
    const [openingDone, setOpeningDone] = useState(false);
    // Came through the check-in on this visit (keep the thank-you visible until it closes).
    const [checkedIn, setCheckedIn] = useState(false);
    const [closed, setClosed] = useState(false);
    const [warm, setWarm] = useState(false);

    const onDone = useCallback(() => setOpeningDone(true), []);
    const onCheckedIn = useCallback(() => setCheckedIn(true), []);
    const onClose = useCallback(() => setClosed(true), []);

    // `admitted` comes from RoleProvider's effect, which runs after ours on hydration but
    // in the same commit, so a stored visitor is known before this can first be true.
    const open = openingDone && !closed && (!admitted || checkedIn);

    // Let in (or past a check-in that couldn't load), their role may re-order the path
    // at any moment: from here on, every chapter is laid out at its real height
    // (components/chapters/lazyLayout), as soon as the browser is free to do it.
    useEffect(() => (admitted || closed ? endLazyLayoutWhenIdle() : undefined), [admitted, closed]);

    useEffect(() => {
        if (admitted) return;
        let timer = 0;
        const start = () => {
            timer = window.setTimeout(() => {
                loadCheckIn().catch(() => {}); // a miss here is retried (or given up) on open
                setWarm(true);
            }, WARM_AFTER_LOAD_MS);
        };
        if (document.readyState === "complete") start();
        else window.addEventListener("load", start, { once: true });
        return () => {
            window.removeEventListener("load", start);
            window.clearTimeout(timer);
        };
    }, [admitted]);

    return (
        <>
            <Opening onDone={onDone} />
            {open && <CheckIn onCheckedIn={onCheckedIn} onClose={onClose} />}
            {warm && !admitted && <CheckInPrefetch />}
        </>
    );
}
