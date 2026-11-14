"use client";

import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { ROLES, type Role } from "@/lib/roles";
import type { Hold } from "@/lib/roleSwitch";
import { captureHold, restoreHold } from "./hold";
import { useRole } from "./RoleProvider";

// "Viewing as Founder · switch". Changes the path at any time without re-asking.
//
// A switch re-orders the chapters under the reader. Before it, we lay the whole page out
// and note which section they're reading and where it sits on screen; once the new order
// is committed (and before it paints) we scroll so that section sits exactly there
// again, or, for a reader still in the first chapter, so the new path starts where the
// old one did (./hold, and the rule in lib/roleSwitch). Path then refreshes
// ScrollTrigger on the next frame.

export default function RoleSwitch() {
    const { role, setRole } = useRole();
    const [open, setOpen] = useState(false);
    const [announcement, setAnnouncement] = useState("");
    const rootRef = useRef<HTMLDivElement>(null);
    const buttonRef = useRef<HTMLButtonElement>(null);
    const holdRef = useRef<Hold | null>(null);
    const menuId = useId();
    const label = ROLES.find((r) => r.id === role)?.label ?? "Guest";

    // Runs after the re-ordered chapters are in the DOM, before the browser paints them.
    useLayoutEffect(() => {
        const hold = holdRef.current;
        holdRef.current = null;
        if (hold) restoreHold(hold);
    }, [role]);

    const choose = (next: Role) => {
        setOpen(false);
        buttonRef.current?.focus();
        if (next === role) return;
        holdRef.current = captureHold(role, next);
        setRole(next);
        const name = ROLES.find((r) => r.id === next)?.label ?? next;
        setAnnouncement(`Viewing as ${name}. The chapters are re-ordered for you.`);
    };

    useEffect(() => {
        if (!open) return;
        const onPointer = (e: PointerEvent) => {
            if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
        };
        const onKey = (e: KeyboardEvent) => {
            if (e.key !== "Escape") return;
            setOpen(false);
            buttonRef.current?.focus();
        };
        document.addEventListener("pointerdown", onPointer);
        document.addEventListener("keydown", onKey);
        return () => {
            document.removeEventListener("pointerdown", onPointer);
            document.removeEventListener("keydown", onKey);
        };
    }, [open]);

    return (
        <div ref={rootRef} className="relative">
            <button
                ref={buttonRef}
                type="button"
                aria-expanded={open}
                aria-controls={menuId}
                onClick={() => setOpen((o) => !o)}
                className="flex items-center gap-2 rounded-full border-[1.5px] border-ink bg-sheet px-3 py-2 font-mono text-[11px] font-semibold uppercase leading-none tracking-[0.08em] transition-[box-shadow,transform] duration-200 hover:-translate-x-px hover:-translate-y-px hover:shadow-[3px_3px_0_var(--color-orange)] sm:text-[12px]"
            >
                <span aria-hidden="true" className="h-2 w-2 rounded-full bg-orange" />
                <span className="hidden sm:inline text-muted">Viewing as</span>
                <span className="text-ink">{label}</span>
                <span aria-hidden="true" className="text-muted">·</span>
                <span className="text-blue underline decoration-[1.5px] underline-offset-[3px]">switch</span>
            </button>

            <div
                id={menuId}
                hidden={!open}
                className="print-card absolute right-0 top-[calc(100%+12px)] z-50 w-60 p-2"
            >
                <p className="t-label px-3 pb-2 pt-2">I’m a…</p>
                <ul>
                    {ROLES.map((r) => {
                        const current = r.id === role;
                        return (
                            <li key={r.id}>
                                <button
                                    type="button"
                                    aria-pressed={current}
                                    onClick={() => choose(r.id)}
                                    className="flex w-full items-center justify-between rounded-lg px-3 py-2.5 text-left text-[16px] font-semibold transition-colors hover:bg-ink hover:text-paper aria-pressed:text-blue aria-pressed:hover:text-paper"
                                >
                                    {r.label}
                                    {current && <span aria-hidden="true">●</span>}
                                </button>
                            </li>
                        );
                    })}
                </ul>
            </div>

            <p aria-live="polite" className="sr-only">
                {announcement}
            </p>
        </div>
    );
}
