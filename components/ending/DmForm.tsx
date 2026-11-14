"use client";

import { useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from "react";
import MagneticButton from "@/components/print/MagneticButton";
import RegistrationMark from "@/components/print/RegistrationMark";
import { useRole } from "@/components/role/RoleProvider";
import { ENDING_COPY } from "@/lib/copy";
import { DM_LIMITS, sendDm, validateDm, type DmField } from "@/lib/dm";
import { cn } from "@/lib/utils";

// The message form at the end: a slip printed on lighter stock, with ruled lines to
// write on. It posts to Formspree through lib/dm.ts (the terminal's `dm` uses the same
// module), with the same honeypot and checks. Sent, the slip gets a rubber stamp and
// keeps its size, so nothing below it jumps.

const COPY = ENDING_COPY.form;

type Status = "idle" | "sending" | "sent";
type Problem = { field?: DmField; text: string } | null;

export default function DmForm({
    email: mailTo,
    className,
}: {
    /** Where to write instead if a message can't be sent: Ending passes SITE_CONFIG's,
     *  so lib/config stays out of the page's JavaScript. */
    email: string;
    className?: string;
}) {
    const { role, visitor } = useRole();
    const id = useId();

    // null: untouched, so a checked-in visitor's name fills it in.
    const [name, setName] = useState<string | null>(null);
    const [email, setEmail] = useState("");
    const [message, setMessage] = useState("");
    const [trap, setTrap] = useState("");
    const [status, setStatus] = useState<Status>("idle");
    const [problem, setProblem] = useState<Problem>(null);
    const [sentTo, setSentTo] = useState<{ name: string; email: string } | null>(null);

    const nameRef = useRef<HTMLInputElement>(null);
    const emailRef = useRef<HTMLInputElement>(null);
    const messageRef = useRef<HTMLTextAreaElement>(null);
    const focusField = (f: DmField) => ({ name: nameRef, email: emailRef, message: messageRef })[f].current?.focus();
    const sentRef = useRef<HTMLParagraphElement>(null);
    const nameValue = name ?? visitor?.name ?? "";

    const submit = async (e: FormEvent) => {
        e.preventDefault();
        if (status === "sending") return;
        const input = { name: nameValue, email, message, honeypot: trap };
        const checked = validateDm(input);
        if (!checked.ok) {
            setProblem({ field: checked.field, text: checked.error });
            focusField(checked.field);
            return;
        }
        setProblem(null);
        setStatus("sending");
        const r = await sendDm(input, { source: "site" });
        if (r.ok) {
            setSentTo({ name: checked.value.name, email: checked.value.email });
            setStatus("sent");
            return;
        }
        setStatus("idle");
        setProblem({ field: r.field, text: r.error });
        if (r.field) focusField(r.field);
    };

    const again = () => {
        setMessage("");
        setStatus("idle");
        setSentTo(null);
        window.setTimeout(() => messageRef.current?.focus(), 0);
    };

    // Sent: the form goes inert under the stamp, so focus moves to the thank-you.
    useEffect(() => {
        if (status === "sent") sentRef.current?.focus({ preventScroll: true });
    }, [status]);

    const edit = (field: DmField) => {
        if (problem?.field === field) setProblem(null);
    };

    const sending = status === "sending";
    const sent = status === "sent";
    const titleId = `${id}-title`;
    const left = DM_LIMITS.messageMax - message.length;

    return (
        <div className={cn("print-card dm", className)} data-sent={sent ? "" : undefined}>
            <form
                className="dm-form"
                onSubmit={submit}
                noValidate
                aria-labelledby={titleId}
                aria-hidden={sent || undefined}
                inert={sent}
            >
                <div className="dm-head">
                    <h3 id={titleId} className="dm-title">
                        {COPY.title}
                    </h3>
                    <RegistrationMark size={16} className="text-ink/60" />
                </div>
                <p className="dm-note">{COPY.note}</p>

                <div className="dm-pair">
                    <Field id={`${id}-name`} label={COPY.name} problem={problem} field="name">
                        <input
                            ref={nameRef}
                            id={`${id}-name`}
                            className="dm-input"
                            type="text"
                            name="name"
                            autoComplete="name"
                            maxLength={DM_LIMITS.name}
                            value={nameValue}
                            onChange={(e) => {
                                setName(e.target.value);
                                edit("name");
                            }}
                            readOnly={sending}
                            {...describe(id, "name", problem)}
                        />
                    </Field>
                    <Field id={`${id}-email`} label={COPY.email} problem={problem} field="email">
                        <input
                            ref={emailRef}
                            id={`${id}-email`}
                            className="dm-input"
                            type="email"
                            name="email"
                            inputMode="email"
                            autoComplete="email"
                            autoCapitalize="none"
                            spellCheck={false}
                            maxLength={DM_LIMITS.email}
                            value={email}
                            onChange={(e) => {
                                setEmail(e.target.value);
                                edit("email");
                            }}
                            readOnly={sending}
                            {...describe(id, "email", problem)}
                        />
                    </Field>
                </div>

                <Field
                    id={`${id}-message`}
                    label={COPY.message}
                    problem={problem}
                    field="message"
                    aside={
                        <span className="dm-count" data-low={left < 50 ? "" : undefined} aria-hidden="true">
                            {message.length} / {DM_LIMITS.messageMax}
                        </span>
                    }
                >
                    <textarea
                        ref={messageRef}
                        id={`${id}-message`}
                        className="dm-input dm-lined"
                        name="message"
                        rows={4}
                        maxLength={DM_LIMITS.messageMax}
                        placeholder={COPY.placeholder[role ?? "explorer"]}
                        value={message}
                        onChange={(e) => {
                            setMessage(e.target.value);
                            edit("message");
                        }}
                        readOnly={sending}
                        {...describe(id, "message", problem)}
                    />
                </Field>

                {/* The honeypot: off-screen, out of the tab order, unread by screen readers.
                    Formspree drops any message that fills it. */}
                <div aria-hidden="true" className="dm-trap">
                    <label>
                        Leave this empty
                        <input
                            type="text"
                            name="_gotcha"
                            tabIndex={-1}
                            autoComplete="off"
                            value={trap}
                            onChange={(e) => setTrap(e.target.value)}
                        />
                    </label>
                </div>

                <div className="dm-actions">
                    <MagneticButton type="submit" className="btn-ink" aria-disabled={sending} aria-busy={sending}>
                        {sending ? COPY.sending : COPY.send}
                        {!sending && <span aria-hidden="true">→</span>}
                    </MagneticButton>
                    <p className="sr-only" role="status">
                        {sending ? COPY.sending : ""}
                    </p>
                </div>

                {problem && !problem.field && (
                    <p className="dm-problem" role="alert">
                        {problem.text} {COPY.fallback}{" "}
                        <a href={`mailto:${mailTo}`} className="link-rule [overflow-wrap:anywhere]">
                            {mailTo}
                        </a>
                        .
                    </p>
                )}
            </form>

            {sent && sentTo && (
                <div className="dm-sent" role="status">
                    <span className="dm-stamp" aria-hidden="true">
                        Sent
                    </span>
                    <p ref={sentRef} tabIndex={-1} className="dm-sent-line">
                        {COPY.sent(sentTo.name, sentTo.email)}
                    </p>
                    <button type="button" className="dm-again" onClick={again}>
                        {COPY.another}
                    </button>
                </div>
            )}
        </div>
    );
}

function describe(id: string, field: DmField, problem: Problem) {
    return problem?.field === field ? { "aria-invalid": true, "aria-describedby": `${id}-${field}-error` } : {};
}

function Field({
    id,
    label,
    field,
    problem,
    aside,
    children,
}: {
    id: string;
    label: string;
    field: DmField;
    problem: Problem;
    aside?: ReactNode;
    children: ReactNode;
}) {
    const error = problem?.field === field ? problem.text : null;
    return (
        <div className="dm-field" data-invalid={error ? "" : undefined}>
            <div className="dm-label-row">
                <label htmlFor={id} className="t-label t-label-ink dm-label">
                    {label}
                </label>
                {aside}
            </div>
            {children}
            {error && (
                <p id={`${id}-error`} className="dm-error">
                    {error}
                </p>
            )}
        </div>
    );
}
