"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useRef, useState } from "react";
import { TERMINAL_EVENT, shouldToggleTerminal } from "@/lib/terminal";

// Where the terminal lives: nowhere, until someone presses ` (outside a text field) or
// the footer's "terminal" link. Its code loads on that first open, never with the page.

const Terminal = dynamic(() => import("@/components/Terminal"), { ssr: false });

export default function TerminalHost() {
    const [open, setOpen] = useState(false);
    const openRef = useRef(false);
    const returnTo = useRef<HTMLElement | null>(null);
    // A message on its way (the terminal's `dm`): nothing closes the terminal until it
    // has said whether it went, or the visitor would never know.
    const sendingRef = useRef(false);
    const onSending = useCallback((sending: boolean) => {
        sendingRef.current = sending;
    }, []);

    const show = useCallback(() => {
        if (openRef.current) return;
        // Never over another sheet (the check-in): it holds the page, and the visitor's attention.
        if (document.querySelector('[aria-modal="true"]')) return;
        returnTo.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
        openRef.current = true;
        setOpen(true);
    }, []);

    const hide = useCallback(() => {
        if (!openRef.current || sendingRef.current) return;
        openRef.current = false;
        setOpen(false);
        const back = returnTo.current;
        returnTo.current = null;
        // Back to where they were (the footer link), if it's still on the page.
        if (back?.isConnected) window.setTimeout(() => back.focus({ preventScroll: true }), 0);
    }, []);

    useEffect(() => {
        const onKey = (e: KeyboardEvent) => {
            const target = e.target instanceof HTMLElement ? e.target : null;
            if (!shouldToggleTerminal({ ...pick(e), target })) return;
            if (!openRef.current && document.querySelector('[aria-modal="true"]')) return;
            e.preventDefault(); // the backtick isn't typed anywhere
            if (openRef.current) hide();
            else show();
        };
        window.addEventListener("keydown", onKey);
        window.addEventListener(TERMINAL_EVENT, show);
        return () => {
            window.removeEventListener("keydown", onKey);
            window.removeEventListener(TERMINAL_EVENT, show);
        };
    }, [show, hide]);

    return open ? <Terminal onClose={hide} onSending={onSending} /> : null;
}

function pick(e: KeyboardEvent) {
    return {
        key: e.key,
        altKey: e.altKey,
        ctrlKey: e.ctrlKey,
        metaKey: e.metaKey,
        repeat: e.repeat,
        isComposing: e.isComposing,
        defaultPrevented: e.defaultPrevented,
    };
}
