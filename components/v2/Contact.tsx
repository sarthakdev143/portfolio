"use client";
// components/v2/Contact.tsx
// The last beat's way to reach Sarthak, in plain view: the address (copy it, or mail it),
// and the two forms (a message, the visitor log) a click away in a panel from the right.
// The two buttons fill with gold from the side the pointer comes in on, and empty toward
// the side it leaves by (data-from, app/home.css); from the left for the keyboard.
// The panel slides in with its contents a step behind, and slides back out before it goes
// (data-closing): Escape, the veil and Close all leave the same way.
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { SITE_CONFIG } from "@/lib/config";
import { getLenis } from "@/lib/lenis";
import { track } from "@/lib/track";
import { Message, VisitorLog } from "@/components/home/Contact";
import { Arrow } from "./ui/Arrow";

type Panel = "message" | "log" | null;

const LEAVE = 400; // ms: the panel's exit (app/home.css), a little over

/** Which half of the button the pointer is on as it comes in or goes out. */
const side = (e: React.PointerEvent<HTMLElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    e.currentTarget.dataset.from = e.clientX - r.left < r.width / 2 ? "l" : "r";
};

export default function Contact() {
    const [open, setOpen] = useState<Panel>(null);
    const [closing, setClosing] = useState(false);
    const [copied, setCopied] = useState(false);
    const panelRef = useRef<HTMLDivElement>(null);
    const closeRef = useRef<HTMLButtonElement>(null);
    const opener = useRef<HTMLElement | null>(null);

    const copy = async () => {
        try {
            await navigator.clipboard.writeText(SITE_CONFIG.email);
            setCopied(true);
            track("email_copy", { from: "v2" });
            window.setTimeout(() => setCopied(false), 1800);
        } catch {
            window.location.href = `mailto:${SITE_CONFIG.email}`;
        }
    };

    const show = (p: Exclude<Panel, null>, e: React.MouseEvent<HTMLElement>) => {
        opener.current = e.currentTarget;
        setOpen(p);
        track(p === "message" ? "dm_open" : "visitor_log_open", { from: "v2" });
    };

    useEffect(() => {
        if (!open) return;
        const root = document.documentElement;
        root.dataset.sheet = "open";
        getLenis()?.stop();
        closeRef.current?.focus({ preventScroll: true });
        const onKey = (e: KeyboardEvent) => {
            if (e.key === "Escape") return setClosing(true);
            if (e.key !== "Tab" || !panelRef.current) return;
            const f = [...panelRef.current.querySelectorAll<HTMLElement>("a[href], button:not([disabled]), input, select, textarea, [tabindex]:not([tabindex='-1'])")];
            if (!f.length) return;
            const first = f[0], last = f[f.length - 1];
            if (e.shiftKey && document.activeElement === first) {
                e.preventDefault();
                last.focus();
            } else if (!e.shiftKey && document.activeElement === last) {
                e.preventDefault();
                first.focus();
            }
        };
        window.addEventListener("keydown", onKey);
        const back = opener.current;
        return () => {
            window.removeEventListener("keydown", onKey);
            delete root.dataset.sheet;
            getLenis()?.start();
            back?.focus({ preventScroll: true });
        };
    }, [open]);

    // Closing: the panel plays its exit, then goes (a short fade under reduced motion).
    useEffect(() => {
        if (!closing) return;
        const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        const id = window.setTimeout(() => {
            setOpen(null);
            setClosing(false);
        }, reduce ? 180 : LEAVE);
        return () => window.clearTimeout(id);
    }, [closing]);
    const close = () => setClosing(true);

    return (
        <div className="v2-contact">
            <p className="v2-mail">
                <a href={`mailto:${SITE_CONFIG.email}`} onClick={() => track("email_click", { from: "v2" })}>
                    {SITE_CONFIG.email}
                </a>
                <button type="button" className="v2-mono v2-link v2-copy" onClick={copy} aria-live="polite" data-done={copied || undefined}>
                    {copied ? "Copied" : "Copy"}
                </button>
            </p>
            <div className="v2-acts">
                <button type="button" className="v2-act" onPointerEnter={side} onPointerLeave={side} onClick={(e) => show("message", e)}>
                    Write to me
                </button>
                <button type="button" className="v2-act v2-act-quiet" onPointerEnter={side} onPointerLeave={side} onClick={(e) => show("log", e)}>
                    Sign the visitor log
                </button>
            </div>
            <p className="v2-links v2-links-contact">
                <a className="v2-mono v2-link v2-go" href={SITE_CONFIG.socials.github} target="_blank" rel="noopener noreferrer">
                    <span className="v2-u">GitHub</span> <Arrow d="ne" />
                </a>
                <a className="v2-mono v2-link v2-go" href={SITE_CONFIG.socials.linkedin} target="_blank" rel="noopener noreferrer">
                    <span className="v2-u">LinkedIn</span> <Arrow d="ne" />
                </a>
                <a className="v2-mono v2-link v2-go" href={SITE_CONFIG.resumePath} target="_blank" rel="noopener noreferrer" onClick={() => track("resume_click", { from: "v2-contact" })}>
                    <span className="v2-u">Résumé</span> <Arrow d="ne" />
                </a>
            </p>
            {open &&
                createPortal(
                    <>
                        <div className="v2-veil" aria-hidden="true" onClick={close} data-closing={closing || undefined} />
                        <div
                            ref={panelRef}
                            className="v2-sheet"
                            role="dialog"
                            aria-modal="true"
                            aria-label={open === "message" ? "Write to me" : "Visitor log"}
                            data-lenis-prevent
                            data-closing={closing || undefined}
                        >
                            <div className="v2-sheet-head">
                                <p className="v2-mono">{open === "message" ? "Write to me" : "Visitor log"}</p>
                                <button ref={closeRef} type="button" className="v2-mono v2-link v2-close" onClick={close}>
                                    Close <span aria-hidden="true">✕</span>
                                </button>
                            </div>
                            {open === "message" ? <Message onSent={() => track("message_sent", { from: "v2" })} /> : <VisitorLog onSigned={() => track("visitor_log_signed", { from: "v2" })} />}
                        </div>
                    </>,
                    // Inside the page's wrapper, so its fonts and colours apply.
                    document.querySelector(".v2") ?? document.body,
                )}
        </div>
    );
}
