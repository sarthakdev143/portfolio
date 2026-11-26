"use client";
// components/home/Contact.tsx
// First light again. Two ways to reach out from the page, each opened in a sheet over
// the lake: a message (lib/dm, straight to Sarthak's inbox) or a line in the visitor
// log (/api/checkin, a private Sheet).
import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { SITE_CONFIG } from "@/lib/config";
import { DM_LIMITS, sendDm, type DmField } from "@/lib/dm";
import { ENDING_COPY, VISITOR_LOG } from "@/lib/copy";
import { ROLES, type Role } from "@/lib/roles";
import { validateField, type CheckinField } from "@/lib/checkin/schema";
import { saveVisitor } from "@/lib/checkin/visitor";
import { VISITOR_EVENT } from "@/components/hooks/useVisitor";
import Words from "./Words";
import { inertOutside, lockPageScroll, settleFocus } from "@/components/hooks/scrollLock";

const F = ENDING_COPY.form;

export function Message({ onSent }: { onSent?: () => void } = {}) {
    const [state, setState] = useState<"idle" | "sending" | "sent">("idle");
    const [error, setError] = useState<{ field?: DmField; text: string } | null>(null);
    const [sentTo, setSentTo] = useState<{ name: string; email: string } | null>(null);
    const formRef = useRef<HTMLFormElement>(null);

    const submit = async (e: React.FormEvent<HTMLFormElement>) => {
        e.preventDefault();
        if (state === "sending") return;
        const fd = new FormData(e.currentTarget);
        const input = {
            name: String(fd.get("name") ?? ""),
            email: String(fd.get("email") ?? ""),
            message: String(fd.get("message") ?? ""),
            honeypot: String(fd.get("_gotcha") ?? ""),
        };
        setState("sending");
        setError(null);
        const r = await sendDm(input, { source: "site" });
        if (r.ok) {
            setSentTo({ name: input.name.trim(), email: input.email.trim() });
            setState("sent");
            formRef.current?.reset();
            onSent?.();
        } else {
            setState("idle");
            setError({ field: r.reason === "invalid" ? r.field : undefined, text: r.error });
        }
    };

    if (state === "sent" && sentTo) {
        return (
            <div className="form-done" role="status">
                <p className="body">{F.sent(sentTo.name, sentTo.email)}</p>
                <button type="button" className="cta cta-quiet" onClick={() => setState("idle")}>
                    {F.another}
                </button>
            </div>
        );
    }
    const bad = (f: DmField) => (error?.field === f ? { "aria-invalid": true, "aria-describedby": "dm-error" } : {});
    return (
        <form ref={formRef} className="form" onSubmit={submit} noValidate>
            <div className="field-row">
                <label className="field">
                    <span className="kicker dim">{F.name}</span>
                    <input name="name" autoComplete="name" maxLength={DM_LIMITS.name} required {...bad("name")} />
                </label>
                <label className="field">
                    <span className="kicker dim">{F.email}</span>
                    <input name="email" type="email" autoComplete="email" maxLength={DM_LIMITS.email} required {...bad("email")} />
                </label>
            </div>
            <label className="field">
                <span className="kicker dim">{F.message}</span>
                <textarea name="message" rows={3} placeholder={F.placeholder} maxLength={DM_LIMITS.messageMax} required {...bad("message")} />
            </label>
            {/* The honeypot: hidden from people, filled by bots. */}
            <input className="trap" name="_gotcha" tabIndex={-1} autoComplete="off" aria-hidden="true" />
            <div className="form-foot">
                <button type="submit" className="cta" disabled={state === "sending"}>
                    {state === "sending" ? F.sending : F.send} <span aria-hidden="true">→</span>
                </button>
                <p className="kicker dim">{F.note}</p>
            </div>
            {error && (
                <p id="dm-error" className="form-error" role="alert">
                    {error.text}
                </p>
            )}
        </form>
    );
}

export function VisitorLog({ onSigned }: { onSigned?: () => void } = {}) {
    const [role, setRole] = useState<Role>("explorer");
    const [reason, setReason] = useState<string>(VISITOR_LOG.reasons.explorer[0]);
    const [source, setSource] = useState<string>(VISITOR_LOG.sources[0]);
    const [errors, setErrors] = useState<Partial<Record<CheckinField, string>>>({});
    const [state, setState] = useState<"idle" | "signing" | "signed" | "failed">("idle");
    const [signedAs, setSignedAs] = useState("");
    // When the log was opened: a person takes a few seconds to fill it in (lib/checkin isLikelyBot).
    const opened = useRef(0);
    useEffect(() => {
        opened.current = Date.now();
    }, []);
    const L = VISITOR_LOG;

    const submit = async (e: React.FormEvent<HTMLFormElement>) => {
        e.preventDefault();
        if (state === "signing") return;
        const fd = new FormData(e.currentTarget);
        const pick = (choice: string, other: FormDataEntryValue | null) => (choice === "Other" ? String(other ?? "") : choice);
        const body = {
            name: String(fd.get("name") ?? ""),
            email: String(fd.get("email") ?? ""),
            linkedin: String(fd.get("linkedin") ?? ""),
            role,
            reason: pick(reason, fd.get("reasonOther")),
            source: pick(source, fd.get("sourceOther")),
            honeypot: String(fd.get("company") ?? ""),
            elapsedMs: Date.now() - opened.current,
            referrer: document.referrer,
        };
        const next: Partial<Record<CheckinField, string>> = {};
        for (const f of ["name", "email", "linkedin", "role", "reason", "source"] as const) {
            const r = validateField(f, String(body[f] ?? ""));
            if ("error" in r) next[f] = r.error;
        }
        setErrors(next);
        if (Object.keys(next).length) return;
        setState("signing");
        try {
            const res = await fetch("/api/checkin", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
            const j = (await res.json().catch(() => null)) as { ok?: boolean; errors?: Partial<Record<CheckinField, string>> } | null;
            if (res.ok && j?.ok) {
                saveVisitor(window.localStorage, { name: body.name.trim(), role, at: new Date().toISOString() });
                window.dispatchEvent(new Event(VISITOR_EVENT));
                setSignedAs(body.name);
                setState("signed");
                onSigned?.();
            } else {
                if (j?.errors) setErrors(j.errors);
                setState("failed");
            }
        } catch {
            setState("failed");
        }
    };

    if (state === "signed") {
        return (
            <p className="form-done body" role="status">
                {L.signed(signedAs)}
            </p>
        );
    }
    const err = (f: CheckinField) =>
        errors[f] ? (
            <span className="form-error" id={`log-${f}-error`}>
                {errors[f]}
            </span>
        ) : null;
    const inv = (f: CheckinField) => (errors[f] ? { "aria-invalid": true, "aria-describedby": `log-${f}-error` } : {});
    return (
        <form className="form" onSubmit={submit} noValidate>
            <div className="field-row">
                <label className="field">
                    <span className="kicker dim">{L.labels.name}</span>
                    <input name="name" autoComplete="name" required {...inv("name")} />
                    {err("name")}
                </label>
                <label className="field">
                    <span className="kicker dim">{L.labels.email}</span>
                    <input name="email" type="email" autoComplete="email" required {...inv("email")} />
                    {err("email")}
                </label>
            </div>
            <div className="field-row">
                <label className="field">
                    <span className="kicker dim">{L.labels.role}</span>
                    <select
                        value={role}
                        onChange={(e) => {
                            const r = e.target.value as Role;
                            setRole(r);
                            setReason(L.reasons[r][0]);
                        }}
                    >
                        {ROLES.map((r) => (
                            <option key={r.id} value={r.id}>
                                {r.label}
                            </option>
                        ))}
                    </select>
                </label>
                <label className="field">
                    <span className="kicker dim">{L.labels.reason}</span>
                    <select value={reason} onChange={(e) => setReason(e.target.value)} {...inv("reason")}>
                        {L.reasons[role].map((r) => (
                            <option key={r}>{r}</option>
                        ))}
                    </select>
                    {reason === "Other" && <input name="reasonOther" placeholder={L.placeholders.other} aria-label={L.labels.reason} />}
                    {err("reason")}
                </label>
            </div>
            <div className="field-row">
                <label className="field">
                    <span className="kicker dim">{L.labels.source}</span>
                    <select value={source} onChange={(e) => setSource(e.target.value)} {...inv("source")}>
                        {L.sources.map((s) => (
                            <option key={s}>{s}</option>
                        ))}
                    </select>
                    {source === "Other" && <input name="sourceOther" placeholder={L.placeholders.other} aria-label={L.labels.source} />}
                    {err("source")}
                </label>
                <label className="field">
                    <span className="kicker dim">{L.labels.linkedin}</span>
                    <input name="linkedin" placeholder={L.placeholders.linkedin} {...inv("linkedin")} />
                    {err("linkedin")}
                </label>
            </div>
            <input className="trap" name="company" tabIndex={-1} autoComplete="off" aria-hidden="true" />
            <div className="form-foot">
                <button type="submit" className="cta" disabled={state === "signing"}>
                    {state === "signing" ? L.signing : L.sign} <span aria-hidden="true">→</span>
                </button>
                <p className="kicker dim">{L.note}</p>
            </div>
            {state === "failed" && (
                <p className="form-error" role="alert">
                    {L.failed}
                </p>
            )}
        </form>
    );
}

function Sheet({ kind, onKind, onClose }: { kind: "message" | "log"; onKind: (k: "message" | "log") => void; onClose: () => void }) {
    const ref = useRef<HTMLDivElement>(null);
    useEffect(() => {
        const el = ref.current;
        if (!el) return;
        const before = document.activeElement;
        const unlock = lockPageScroll();
        const uninert = inertOutside(el);
        el.querySelector<HTMLElement>('[role="tabpanel"]:not([hidden]) input:not(.trap), [role="tabpanel"]:not([hidden]) textarea')?.focus({ preventScroll: true });
        const onKey = (e: KeyboardEvent) => {
            if (e.key === "Escape") {
                e.preventDefault();
                onClose();
            }
        };
        window.addEventListener("keydown", onKey);
        return () => {
            window.removeEventListener("keydown", onKey);
            uninert();
            unlock();
            if (before instanceof HTMLElement && before.isConnected) before.focus({ preventScroll: true });
            else settleFocus(before);
        };
    }, [onClose]);
    return createPortal(
        <div className="sheet-backdrop" onPointerDown={(e) => e.target === e.currentTarget && onClose()}>
            <div ref={ref} className="sheet" role="dialog" aria-modal="true" aria-labelledby="sheet-title">
                <div className="sheet-head">
                    <div className="tabs" role="tablist" aria-label="Ways to reach out">
                        <button type="button" role="tab" id="tab-message" aria-selected={kind === "message"} aria-controls="pane-message" onClick={() => onKind("message")}>
                            {F.title}
                        </button>
                        <button type="button" role="tab" id="tab-log" aria-selected={kind === "log"} aria-controls="pane-log" onClick={() => onKind("log")}>
                            {VISITOR_LOG.title}
                        </button>
                    </div>
                    <button type="button" className="sheet-close" onClick={onClose}>
                        Close <kbd className="term-kbd">esc</kbd>
                    </button>
                </div>
                <h2 id="sheet-title" className="sr-only">
                    {kind === "message" ? F.title : VISITOR_LOG.title}
                </h2>
                <div id="pane-message" role="tabpanel" aria-labelledby="tab-message" hidden={kind !== "message"}>
                    <Message />
                </div>
                <div id="pane-log" role="tabpanel" aria-labelledby="tab-log" hidden={kind !== "log"}>
                    <VisitorLog />
                </div>
            </div>
        </div>,
        document.body,
    );
}

/** The address, and a small "copy" beside it that says when it has. */
function Email() {
    const [copied, setCopied] = useState(false);
    const copy = async () => {
        try {
            await navigator.clipboard.writeText(SITE_CONFIG.email);
            setCopied(true);
            window.setTimeout(() => setCopied(false), 1800);
        } catch {
            window.location.href = "mailto:" + SITE_CONFIG.email;
        }
    };
    return (
        <p className="mail rise">
            <a className="mail-link" href={"mailto:" + SITE_CONFIG.email}>
                {SITE_CONFIG.email}
            </a>
            <button type="button" className="mail-copy" onClick={copy} aria-live="polite" data-copied={copied}>
                {copied ? "Copied" : "Copy"}
            </button>
        </p>
    );
}

/** First light again, set like the opening: the lake says HELLO, a new drop gathers. */
export default function Contact({ footer }: { footer: React.ReactNode }) {
    const [sheet, setSheet] = useState<"message" | "log" | null>(null);
    const close = useCallback(() => setSheet(null), []);
    return (
        <div className="ch-stick">
            <div className="frame contact-frame">
                <h2 className="title title-xl">
                    <Words text={ENDING_COPY.headline} />
                </h2>
                <Email />
                <ul className="contact-links rise">
                    <li>
                        <a href={SITE_CONFIG.socials.github} target="_blank" rel="noopener noreferrer" data-scramble-hover="">
                            {ENDING_COPY.links.github} <span className="arr" aria-hidden="true">↗</span>
                        </a>
                    </li>
                    <li>
                        <a href={SITE_CONFIG.socials.linkedin} target="_blank" rel="noopener noreferrer" data-scramble-hover="">
                            {ENDING_COPY.links.linkedin} <span className="arr" aria-hidden="true">↗</span>
                        </a>
                    </li>
                    <li>
                        <a href={SITE_CONFIG.resumePath} download data-scramble-hover="">
                            {ENDING_COPY.links.resume} <span className="arr" aria-hidden="true">↓</span>
                        </a>
                    </li>
                    <li className="sep" aria-hidden="true" />
                    <li>
                        <button type="button" onClick={() => setSheet("message")} aria-haspopup="dialog" data-scramble-hover="">
                            {F.title}
                        </button>
                    </li>
                    <li>
                        <button type="button" onClick={() => setSheet("log")} aria-haspopup="dialog" data-scramble-hover="">
                            Visitor log
                        </button>
                    </li>
                </ul>
            </div>
            <div className="contact-foot">{footer}</div>
            {sheet && <Sheet kind={sheet} onKind={setSheet} onClose={close} />}
        </div>
    );
}
