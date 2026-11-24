"use client";

import {
    useCallback,
    useEffect,
    useId,
    useReducer,
    useRef,
    useState,
    type AnimationEvent,
    type FormEvent,
    type KeyboardEvent,
    type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import Host from "@/components/host/Host";
import HostBubble from "@/components/host/HostBubble";
import MagneticButton from "@/components/print/MagneticButton";
import { prefersReducedMotion } from "@/components/print/useReducedMotion";
import { useRole } from "@/components/role/RoleProvider";
import { checkinReducer, initialCheckin, type Step } from "@/lib/checkin/flow";
import type { CheckinInput } from "@/lib/checkin/schema";
import { saveVisitor } from "@/lib/checkin/visitor";
import { SITE_CONFIG } from "@/lib/config";
import { CHECKIN_PROMPTS, CHECKIN_TITLE, firstName } from "@/lib/copy";
import CheckInPrefetch, { CHECKIN_HOST_SIZES } from "./CheckInPrefetch";
import CheckInShell from "./CheckInShell";
import { settleFocus } from "./scrollLock";
import {
    QUESTIONS,
    buildPayload,
    choicesFor,
    draftFor,
    hostFace,
    hostLine,
    hostPose,
    isQuestion,
    outcomeOf,
    questionNumber,
    visitorFrom,
    type Choice,
    type SendOutcome,
} from "./conversation";

// The check-in: after the opening, the host asks a few questions, one at a time, in his
// speech bubble; the visitor answers in theirs. The answers go to POST /api/checkin,
// the visitor is remembered in this browser, and their role picks their path.
//
// Offered as a dismissible corner card (globals.css, "Check-in") that never blocks or
// locks the page beneath: the visitor can scroll past it, dismiss it with the close
// button or Escape, or answer whenever they want. It leaves on its own when #contact
// enters the viewport.

type Props = {
    /** Called as the visitor is let in, together with `admit`: the opening then greets
     *  them as just met, not as back. */
    onCheckedIn: () => void;
    /** Called once the card has lifted away. */
    onClose: () => void;
};

type Answers = Partial<CheckinInput>;

/** Past this, a submit that hasn't answered lets the visitor in anyway. */
const SEND_TIMEOUT_MS = 8000;
/** How long he celebrates a role pick before asking the next question. */
const CHEER_MS = 1100;
/** How long the thank-you stays up, once typed, before the card lifts. */
const DONE_HOLD_MS = 1800;
/** Replies ignore clicks this soon after a question opens: a double-click on the last
 *  question's reply must not answer this one with whatever is under the pointer. */
const REPLY_SETTLE_MS = 280;
/** In case the lift's animationend never arrives. */
const LEAVE_FALLBACK_MS = 1100;
/** The bubble's tail lands on his head: the face sits 0.272 × his height in from the
 *  right of his box (talk pose, measured; the box keeps it there across poses). */
const TAIL_INSET = "calc(var(--host-h) * 0.272 - 8px)";

const ARROWS: Record<string, number> = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 };

function browserStorage(): Storage | null {
    try {
        return window.localStorage;
    } catch {
        return null; // blocked storage: the visitor still gets in, just isn't remembered
    }
}

export default function CheckIn({ onCheckedIn, onClose }: Props) {
    const { admit } = useRole();
    const [state, dispatch] = useReducer(checkinReducer, initialCheckin);
    const [cheering, setCheering] = useState(false);
    const [leaving, setLeaving] = useState(false);
    const rootRef = useRef<HTMLDivElement>(null);
    const trapRef = useRef<HTMLInputElement>(null);
    const hadFocusRef = useRef(false);
    // Element outside the card that held focus right before focus entered it, so
    // dismissing returns focus where the visitor actually was rather than mount time.
    const focusBeforeRef = useRef<Element | null>(null);
    const startedAt = useRef(0);
    const live = useRef(true);
    const leavingRef = useRef(false);
    const abortRef = useRef<AbortController | null>(null);
    const timers = useRef<number[]>([]);
    const titleId = useId();
    const askId = useId();

    const later = useCallback((fn: () => void, ms: number) => {
        timers.current.push(window.setTimeout(fn, ms));
    }, []);

    // While open: the clock for the bot check runs, and the rest of the page stays free
    // to read, scroll, and tab through. When closed, restore focus only if it was inside
    // this card so auto-dismissing on scroll never yanks focus or scroll position.
    useEffect(() => {
        startedAt.current = performance.now();
        live.current = true;
        const root = rootRef.current;
        const pending = timers.current;
        return () => {
            live.current = false;
            abortRef.current?.abort();
            for (const t of pending) window.clearTimeout(t);
            if (root?.contains(document.activeElement) || hadFocusRef.current) {
                settleFocus(focusBeforeRef.current);
            }
        };
    }, []);

    const letIn = useCallback(
        (answers: Answers) => {
            const visitor = visitorFrom(answers, new Date());
            saveVisitor(browserStorage(), visitor);
            onCheckedIn();
            admit(visitor);
            dispatch({ type: "submitted" });
        },
        [admit, onCheckedIn],
    );

    const send = useCallback(
        async (answers: Answers) => {
            const controller = new AbortController();
            abortRef.current = controller;
            const timeout = window.setTimeout(() => controller.abort(), SEND_TIMEOUT_MS);
            const company = trapRef.current?.value ?? "";
            let outcome: SendOutcome = { admit: true };
            try {
                const res = await fetch("/api/checkin", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify(
                        buildPayload(answers, company, performance.now() - startedAt.current, document.referrer),
                    ),
                    signal: controller.signal,
                });
                outcome = outcomeOf(res.status, await res.json().catch(() => null));
            } catch {
                // Offline, timed out, or no answer: the visitor still gets in.
            } finally {
                window.clearTimeout(timeout);
            }
            // Closed mid-flight (the abort above): not a failure, and nothing to update.
            if (!live.current) return;
            if (outcome.admit) letIn(answers);
            // Turned down: back to the question the server named (or the last), saying why.
            else dispatch({ type: "failed", message: outcome.message, field: outcome.field });
        },
        [letIn],
    );

    /** Answers the current question; false if the reply didn't pass. */
    const answer = useCallback(
        (value: string): boolean => {
            const next = checkinReducer(state, { type: "answer", value });
            dispatch({ type: "answer", value });
            if (next.error) return false;
            if (state.step === "role") {
                setCheering(true);
                later(() => setCheering(false), CHEER_MS);
            }
            if (next.step === "submitting") void send(next.answers);
            return true;
        },
        [state, send, later],
    );

    const back = useCallback(() => dispatch({ type: "back" }), []);
    const skip = useCallback(() => dispatch({ type: "skip" }), []);

    const leave = useCallback(() => {
        if (leavingRef.current) return;
        leavingRef.current = true;
        if (prefersReducedMotion()) {
            onClose();
            return;
        }
        setLeaving(true);
        later(onClose, LEAVE_FALLBACK_MS);
    }, [onClose, later]);

    // Once the thank-you has been said, hold a beat, then let them in. (Handed to the
    // bubble only on that step: under reduced motion it reports the line said in the
    // same commit the step changes, before any effect of ours could note the step.)
    const onThanksSaid = useCallback(() => later(leave, DONE_HOLD_MS), [later, leave]);

    // Escape dismisses the card whether focus is inside it or elsewhere on the page,
    // unless an IME composition is active, a nested "Other" field already handled
    // Escape, a modal overlay is open, or a header dropdown (RoleSwitch) is open.
    // Record open overlays/menus in capture phase before document-level listeners
    // (like RoleSwitch) close and flush their state on the same Escape keypress,
    // then act in bubble phase after nested form handlers can call preventDefault.
    useEffect(() => {
        let blockedEvent: globalThis.KeyboardEvent | null = null;
        const hasBlockingOverlay = () =>
            Boolean(
                rootRef.current?.inert ||
                    document.querySelector('[aria-modal="true"], header button[aria-expanded="true"]'),
            );
        const onWindowKeyDownCapture = (e: globalThis.KeyboardEvent) => {
            if (e.key !== "Escape") return;
            blockedEvent = hasBlockingOverlay() ? e : null;
        };
        const onWindowKeyDown = (e: globalThis.KeyboardEvent) => {
            const blocked = blockedEvent === e;
            blockedEvent = null;
            if (e.key !== "Escape" || e.defaultPrevented || e.isComposing || blocked) return;
            if (hasBlockingOverlay()) return;
            e.preventDefault();
            leave();
        };
        window.addEventListener("keydown", onWindowKeyDownCapture, true);
        window.addEventListener("keydown", onWindowKeyDown);
        return () => {
            window.removeEventListener("keydown", onWindowKeyDownCapture, true);
            window.removeEventListener("keydown", onWindowKeyDown);
        };
    }, [leave]);

    // Auto-dismiss when the closing #contact section enters the viewport so the card
    // never covers the contact links or DM form.
    useEffect(() => {
        if (typeof IntersectionObserver === "undefined") return;
        const contact = document.getElementById("contact");
        if (!contact) return;
        const observer = new IntersectionObserver((entries) => {
            if (entries.some((entry) => entry.isIntersecting)) {
                observer.disconnect();
                leave();
            }
        });
        observer.observe(contact);
        return () => observer.disconnect();
    }, [leave]);

    const onAnimationEnd = (e: AnimationEvent<HTMLDivElement>) => {
        if (e.target === e.currentTarget && e.animationName === "checkin-lift") onClose();
    };

    const n = questionNumber(state.step);
    const face = hostFace(state, cheering);
    const first = state.step === "name" && state.answers.name === undefined;
    const done = state.step === "done";
    const title = done ? CHECKIN_TITLE.done(firstName(state.answers.name)) : CHECKIN_TITLE;

    return createPortal(
        <div
            ref={rootRef}
            className="checkin"
            data-leaving={leaving ? "" : undefined}
            onFocusCapture={(e) => {
                if (
                    !hadFocusRef.current &&
                    e.relatedTarget instanceof Element &&
                    !rootRef.current?.contains(e.relatedTarget)
                ) {
                    focusBeforeRef.current = e.relatedTarget;
                }
                hadFocusRef.current = true;
            }}
            onBlurCapture={(e) => {
                if (!(e.relatedTarget instanceof Node && rootRef.current?.contains(e.relatedTarget))) {
                    hadFocusRef.current = false;
                }
            }}
            onAnimationEnd={onAnimationEnd}
        >
            <CheckInShell titleId={titleId} onClose={leave}>
                <div className="checkin-sheet">
                    <div className="checkin-slug">
                        <p className="t-label t-label-ink">
                            <span className="tabular-nums">00</span>
                            <span className="t-slash" aria-hidden="true">
                                /
                            </span>
                            Check-in
                        </p>
                        <span aria-hidden="true" className="checkin-slug-rule" />
                        <p className="t-label tabular-nums">{n ? `${n} of ${QUESTIONS.length}` : "All set"}</p>
                    </div>

                    <div className="checkin-body">
                        <h2 key={title.lead} id={titleId} className="checkin-title">
                            <span>{title.lead}</span>
                            <em className="t-accent">{title.accent}</em>
                        </h2>

                        <div id={askId} className="checkin-ask">
                            <HostBubble
                                text={hostLine(state)}
                                face={face}
                                side="right"
                                tailInset={TAIL_INSET}
                                onDone={state.step === "done" ? onThanksSaid : undefined}
                            />
                        </div>

                        <div className="checkin-figure">
                            <Host pose={hostPose(state, cheering)} face={face} height="100%" sizes={CHECKIN_HOST_SIZES} />
                        </div>

                        <Reply
                            key={state.step}
                            step={state.step}
                            answers={state.answers}
                            error={state.error}
                            askId={askId}
                            first={first}
                            onAnswer={answer}
                            onSkip={skip}
                            onBack={back}
                            onEnter={leave}
                        />
                    </div>
                </div>
            </CheckInShell>

            {/* The honeypot: off-screen, unreachable by keyboard, unread by screen readers,
                and outside every <form> so autofill never puts a real visitor's company in it. */}
            <div aria-hidden="true" className="checkin-trap">
                <label>
                    Company
                    <input ref={trapRef} type="text" name="company" tabIndex={-1} autoComplete="off" defaultValue="" />
                </label>
            </div>

            <CheckInPrefetch />
            <p role="alert" className="sr-only">
                {state.error ?? ""}
            </p>
        </div>,
        document.body,
    );
}

type ReplyProps = {
    step: Step;
    answers: Answers;
    error: string | null;
    /** The host's bubble: what's being asked, so it describes every reply. */
    askId: string;
    /** The very first question, as the card arrives: its reply waits for the card. */
    first: boolean;
    onAnswer: (value: string) => boolean;
    onSkip: () => void;
    onBack: () => void;
    onEnter: () => void;
};

/** The visitor's side of one question: a typed reply, or replies to pick from. */
function Reply({ step, answers, error, askId, first, onAnswer, onSkip, onBack, onEnter }: ReplyProps) {
    const [initial] = useState(() => draftFor(step, answers));
    const [text, setText] = useState(initial.text);
    const [otherOpen, setOtherOpen] = useState(initial.other);
    const [nudge, setNudge] = useState(0);
    const [privacyOpen, setPrivacyOpen] = useState(false);

    const rootRef = useRef<HTMLDivElement>(null);
    const inputRef = useRef<HTMLInputElement>(null);
    const chipsRef = useRef<HTMLDivElement>(null);
    const otherChipRef = useRef<HTMLButtonElement>(null);
    const settled = useRef(false);
    const mounted = useRef(false);
    const inputId = useId();
    const noteId = useId();
    const detailId = useId();

    const choices = choicesFor(step, answers);
    const typed = choices === null || otherOpen;
    const canBack = step !== "name" && isQuestion(step);

    useEffect(() => {
        const t = window.setTimeout(() => (settled.current = true), REPLY_SETTLE_MS);
        return () => window.clearTimeout(t);
    }, []);

    // Focus follows the conversation once the visitor has engaged (later steps or
    // opening "Other"), without stealing focus or opening a mobile keyboard uninvited
    // when the non-blocking card first arrives.
    useEffect(() => {
        const firstRun = !mounted.current;
        mounted.current = true;
        if (firstRun && first) return;
        if (!firstRun && !otherOpen) return;
        if (inputRef.current) return inputRef.current.focus({ preventScroll: true });
        const chips = chipsRef.current;
        if (chips) {
            const picked = chips.querySelector<HTMLElement>('[aria-pressed="true"]');
            return (picked ?? chips.querySelector<HTMLElement>("button"))?.focus({ preventScroll: true });
        }
        rootRef.current?.querySelector<HTMLElement>("button, [tabindex]")?.focus({ preventScroll: true });
    }, [first, otherOpen]);

    const submit = (e: FormEvent) => {
        e.preventDefault();
        if (!typed) return;
        if (!onAnswer(text)) setNudge((k) => k + 1);
    };

    const pick = (c: Choice) => {
        if (!settled.current) return;
        if (c.other) setOtherOpen(true);
        else onAnswer(c.value);
    };

    const onKeyDown = (e: KeyboardEvent<HTMLFormElement>) => {
        // A held Enter mustn't answer the next question too.
        if (e.key === "Enter" && e.repeat) return e.preventDefault();
        if (e.key === "Escape" && choices && otherOpen) {
            e.preventDefault();
            e.stopPropagation();
            setOtherOpen(false);
            otherChipRef.current?.focus({ preventScroll: true });
        }
    };

    // Arrow keys walk the replies, as in any list of options.
    const onChipKeys = (e: KeyboardEvent<HTMLDivElement>) => {
        const delta = ARROWS[e.key];
        const items = Array.from(e.currentTarget.querySelectorAll<HTMLButtonElement>("button"));
        const i = items.indexOf(document.activeElement as HTMLButtonElement);
        let next: number | null = null;
        if (delta !== undefined) next = (i + delta + items.length) % items.length;
        else if (e.key === "Home") next = 0;
        else if (e.key === "End") next = items.length - 1;
        if (next === null) return;
        e.preventDefault();
        items[next].focus();
    };

    if (step === "done") {
        return (
            <div ref={rootRef} className="checkin-reply" data-step="done">
                <MagneticButton className="btn-ink" onClick={onEnter} aria-describedby={askId}>
                    {CHECKIN_PROMPTS.done.action}
                    <span aria-hidden="true">→</span>
                </MagneticButton>
            </div>
        );
    }

    if (step === "submitting") {
        return (
            <div ref={rootRef} className="checkin-reply" data-step="submitting">
                <p tabIndex={-1} className="t-label checkin-sending">
                    Sending…
                </p>
            </div>
        );
    }

    const copy = CHECKIN_PROMPTS[step];
    const otherCopy = step === "reason" || step === "source" ? CHECKIN_PROMPTS[step].other : null;
    const note = step === "role" ? CHECKIN_PROMPTS.role.note : null;
    const describedBy = [askId, note || step === "name" ? noteId : null].filter(Boolean).join(" ");
    const field = typed ? textField(step, otherCopy) : null;

    return (
        <div ref={rootRef} className="checkin-reply" data-step={step} data-first={first ? "" : undefined}>
            <form noValidate onSubmit={submit} onKeyDown={onKeyDown} className="checkin-form">
                {choices && (
                    <fieldset className="checkin-fieldset" aria-describedby={describedBy}>
                        <legend className="t-label t-label-ink checkin-label">{copy.label}</legend>
                        <div ref={chipsRef} className="checkin-choices" data-step={step} onKeyDown={onChipKeys}>
                            {choices.map((c) => (
                                <button
                                    key={c.value}
                                    ref={c.other ? otherChipRef : undefined}
                                    type="button"
                                    className="checkin-choice"
                                    aria-pressed={c.other ? undefined : initial.picked === c.value}
                                    aria-expanded={c.other ? otherOpen : undefined}
                                    onClick={() => pick(c)}
                                >
                                    {c.label}
                                </button>
                            ))}
                        </div>
                        {note && (
                            <p id={noteId} className="checkin-note">
                                {note}
                            </p>
                        )}
                    </fieldset>
                )}

                {field && (
                    <div className="checkin-field">
                        <label htmlFor={inputId} className="t-label t-label-ink checkin-label">
                            {field.label}
                        </label>
                        <Say invalid={error !== null} nudge={nudge}>
                            <input
                                ref={inputRef}
                                id={inputId}
                                className="checkin-input"
                                value={text}
                                onChange={(e) => setText(e.target.value)}
                                aria-describedby={describedBy}
                                aria-invalid={error !== null}
                                {...field.attrs}
                            />
                            <button
                                type="submit"
                                className="checkin-send"
                                aria-label={step === "source" ? "Send" : "Next"}
                            >
                                <svg aria-hidden="true" width="20" height="20" viewBox="0 0 20 20" fill="none">
                                    <path
                                        d="M3 10h13M11 4.5 16.5 10 11 15.5"
                                        stroke="currentColor"
                                        strokeWidth="2.2"
                                        strokeLinecap="square"
                                    />
                                </svg>
                            </button>
                        </Say>
                    </div>
                )}

                <div className="checkin-keys">
                    {canBack && (
                        <button type="button" className="checkin-key" onClick={onBack}>
                            <span aria-hidden="true">←</span>
                            Back
                        </button>
                    )}
                    {typed && (
                        <span className="checkin-key checkin-hint" aria-hidden="true">
                            <kbd className="checkin-kbd">Enter ↵</kbd>
                            to {step === "source" ? "send" : "answer"}
                        </span>
                    )}
                    {step === "linkedin" && (
                        <button type="button" className="checkin-key checkin-skip" onClick={onSkip}>
                            {CHECKIN_PROMPTS.linkedin.skip}
                            <span aria-hidden="true">→</span>
                        </button>
                    )}
                </div>

                {step === "name" && (
                    <div className="checkin-note">
                        <p>
                            <span id={noteId}>{CHECKIN_PROMPTS.name.privacy}</span>{" "}
                            <button
                                type="button"
                                className="checkin-more"
                                aria-expanded={privacyOpen}
                                aria-controls={detailId}
                                onClick={() => setPrivacyOpen((o) => !o)}
                            >
                                {CHECKIN_PROMPTS.name.privacyMore}
                            </button>
                        </p>
                        <p id={detailId} hidden={!privacyOpen} className="checkin-detail">
                            {CHECKIN_PROMPTS.name.privacyDetail}{" "}
                            <a href={`mailto:${SITE_CONFIG.email}`} className="link-rule [overflow-wrap:anywhere]">
                                {SITE_CONFIG.email}
                            </a>
                            .
                        </p>
                    </div>
                )}
            </form>
        </div>
    );
}

type FieldCopy = { label: string; placeholder: string } | null;

/** The typed field for a question: its label and the input's hints for keyboards and autofill. */
function textField(step: Step, other: FieldCopy) {
    switch (step) {
        case "name":
            return {
                label: CHECKIN_PROMPTS.name.label,
                attrs: { type: "text", name: "name", autoComplete: "name", maxLength: 80, enterKeyHint: "next" },
            } as const;
        case "email":
            return {
                label: CHECKIN_PROMPTS.email.label,
                attrs: {
                    type: "email",
                    name: "email",
                    autoComplete: "email",
                    inputMode: "email",
                    maxLength: 254,
                    spellCheck: false,
                    autoCapitalize: "none",
                    enterKeyHint: "next",
                    placeholder: CHECKIN_PROMPTS.email.placeholder,
                },
            } as const;
        case "linkedin":
            return {
                label: CHECKIN_PROMPTS.linkedin.label,
                attrs: {
                    type: "text",
                    name: "linkedin",
                    autoComplete: "url",
                    inputMode: "url",
                    maxLength: 200,
                    spellCheck: false,
                    autoCapitalize: "none",
                    enterKeyHint: "next",
                    placeholder: CHECKIN_PROMPTS.linkedin.placeholder,
                },
            } as const;
        default:
            return {
                label: other?.label ?? "",
                attrs: {
                    type: "text",
                    name: step,
                    autoComplete: "off",
                    maxLength: step === "reason" ? 200 : 120,
                    enterKeyHint: step === "source" ? "send" : "next",
                    placeholder: other?.placeholder,
                },
            } as const;
    }
}

/** The visitor's speech bubble: the host's card language, in blue, its tail toward them. */
function Say({ children, invalid, nudge }: { children: ReactNode; invalid: boolean; nudge: number }) {
    return (
        <div
            className="checkin-say"
            data-invalid={invalid ? "" : undefined}
            // Alternating names restart the nudge on every miss, without remounting the input.
            data-nudge={nudge === 0 ? undefined : nudge % 2 ? "a" : "b"}
        >
            {children}
            <svg aria-hidden="true" className="checkin-say-tail" width="30" height="28" viewBox="0 0 30 28">
                <polygon points="28,-1 12,-1 6,18" className="checkin-say-tail-shadow" />
                <polygon points="28,-1 12,-1 6,18" fill="var(--color-sheet)" />
                <polyline
                    points="28,1 6,18 12,1"
                    fill="none"
                    stroke="var(--color-ink)"
                    strokeWidth={2}
                    strokeLinejoin="miter"
                />
            </svg>
        </div>
    );
}
