"use client";

import { useEffect, useId, useRef, useState } from "react";
import { ROLES } from "@/lib/roles";
import { useRole } from "./RoleProvider";

// "Viewing as Founder · switch". Changes the path at any time without re-asking.
// Task 8 adds the ScrollTrigger refresh once chapters animate.

export default function RoleSwitch() {
    const { role, setRole } = useRole();
    const [open, setOpen] = useState(false);
    const rootRef = useRef<HTMLDivElement>(null);
    const buttonRef = useRef<HTMLButtonElement>(null);
    const menuId = useId();
    const label = ROLES.find((r) => r.id === role)?.label ?? "Guest";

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
                                    onClick={() => {
                                        setRole(r.id);
                                        setOpen(false);
                                        buttonRef.current?.focus();
                                    }}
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
        </div>
    );
}
