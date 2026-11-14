"use client";

import {
    useCallback,
    useEffect,
    useId,
    useLayoutEffect,
    useRef,
    useState,
    type FormEvent,
    type KeyboardEvent,
    type MouseEvent,
} from "react";
import { SITE_CONFIG } from "@/lib/config";
import { ENDING_COPY } from "@/lib/copy";
import { DM_LIMITS, sendDm, validateDm, type DmField } from "@/lib/dm";
import { TERMINAL_PROMPT_ATTR } from "@/lib/terminal";
import { useRole } from "@/components/role/RoleProvider";
import { prefersReducedMotion } from "@/components/print/useReducedMotion";
import { lockPageScroll } from "@/components/checkin/scrollLock";
import { WELCOME, complete, run, suggest, type Line } from "@/components/terminal/commands";

// The terminal easter egg, printed: a sheet of continuous-feed paper with sprocket
// holes down its margins, ink type, riso-blue commands and orange for what went wrong.
// Opened with ` or the footer's "terminal" link (components/terminal/TerminalHost).
// What it says lives in components/terminal/commands.ts; `dm` sends through lib/dm.ts,
// the same module as the form at the end of the page.

type Printed =
    | { kind: "input"; text: string }
    | { kind: "line"; line: Line; error?: boolean };
type Entry = Printed & { id: number };

/** The printer's pace: a short think, then a line at a time. Off under reduced motion. */
const THINK_MS = 140;
const LINE_MS = 24;

const wait = (ms: number) => new Promise<void>((r) => window.setTimeout(r, ms));

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]):not([tabindex="-1"]), textarea:not([disabled])';

export default function Terminal({
    onClose,
    onSending,
}: {
    /** Asks to close. The host ignores it while a message is on its way. */
    onClose: () => void;
    /** Told when a `dm` starts and stops sending, so nothing closes the terminal meanwhile
     *  (Close, the backdrop, Esc and the backtick alike): the visitor sees the outcome. */
    onSending: (sending: boolean) => void;
}) {
    const { visitor } = useRole();
    const titleId = useId();

    const [entries, setEntries] = useState<Entry[]>(() => WELCOME.map((line, i) => ({ id: -1 - i, kind: "line", line })));
    const [input, setInput] = useState("");
    const [busy, setBusy] = useState(false);
    const [dmOpen, setDmOpen] = useState(false);
    const [sending, setSending] = useState(false);
    const [hint, setHint] = useState<string[]>([]);

    const nextId = useRef(0);
    const alive = useRef(true);
    const typed = useRef<string[]>([]);
    const historyAt = useRef(-1);
    const draft = useRef("");

    const backdropRef = useRef<HTMLDivElement>(null);
    const rootRef = useRef<HTMLDivElement>(null);
    const scrollRef = useRef<HTMLDivElement>(null);
    const sheetRef = useRef<HTMLDivElement>(null);
    const promptRef = useRef<HTMLInputElement>(null);

    // While open, the page is held still and everything else on it is inert: focus can't
    // wander behind the sheet (a click that drops it on <body> can't Tab out of here), and
    // screen readers stay in it.
    useEffect(() => {
        alive.current = true;
        const release = lockPageScroll();
        const sheet = backdropRef.current;
        const others = Array.from(document.body.children).filter(
            (el): el is HTMLElement => el instanceof HTMLElement && !el.contains(sheet) && !el.inert,
        );
        for (const el of others) el.inert = true;
        return () => {
            alive.current = false;
            for (const el of others) el.inert = false;
            release();
        };
    }, []);

    const sendingNow = useCallback(
        (on: boolean) => {
            setSending(on);
            onSending(on);
        },
        [onSending],
    );
    // Gone (whatever closed it), nothing is still sending from here.
    useEffect(() => () => onSending(false), [onSending]);

    // The paper feeds up: always show the newest line, in the same frame it's printed…
    useLayoutEffect(() => {
        const el = scrollRef.current;
        if (el) el.scrollTop = el.scrollHeight;
    }, [entries, dmOpen, hint]);

    // …and whenever what's on it grows any other way (the `dm` form's error line).
    useEffect(() => {
        const sheet = sheetRef.current;
        const paper = scrollRef.current;
        if (!sheet || !paper) return;
        const ro = new ResizeObserver(() => {
            paper.scrollTop = paper.scrollHeight;
        });
        ro.observe(sheet);
        return () => ro.disconnect();
    }, []);

    const append = useCallback((items: Printed[]) => {
        if (!alive.current) return;
        setEntries((prev) => [...prev, ...items.map((e) => ({ ...e, id: nextId.current++ }) as Entry)]);
    }, []);

    const print = useCallback(
        async (lines: Line[], error?: boolean) => {
            if (prefersReducedMotion()) return append(lines.map((line) => ({ kind: "line", line, error })));
            await wait(THINK_MS);
            for (const line of lines) {
                if (!alive.current) return;
                append([{ kind: "line", line, error }]);
                await wait(LINE_MS);
            }
        },
        [append],
    );

    // The prompt has the focus whenever it's there: on open, and back from `dm`.
    useEffect(() => {
        if (!dmOpen) promptRef.current?.focus();
    }, [dmOpen]);

    const submit = async (e: FormEvent) => {
        e.preventDefault();
        if (busy || dmOpen) return;
        const cmd = input;
        setInput("");
        setHint([]);
        historyAt.current = -1;
        append([{ kind: "input", text: cmd }]);
        if (!cmd.trim()) return;
        typed.current = [cmd.trim(), ...typed.current.filter((c) => c !== cmd.trim())].slice(0, 50);

        const result = run(cmd, { visitor, now: new Date() });
        if (result.kind === "clear") return setEntries([]);
        if (result.kind === "exit") return onClose();

        setBusy(true);
        await print(result.lines, result.kind === "print" ? result.error : false);
        if (!alive.current) return;
        if (result.kind === "dm") setDmOpen(true);
        else append([{ kind: "line", line: [] }]);
        setBusy(false);
    };

    const onPromptKeys = (e: KeyboardEvent<HTMLInputElement>) => {
        if (e.key === "Tab" && !e.shiftKey) {
            if (!input.trim()) return; // an empty line: Tab moves focus, as usual
            e.preventDefault();
            const c = complete(input);
            setInput(c.value);
            setHint(c.options);
            return;
        }
        if (e.key === "ArrowUp" || e.key === "ArrowDown") {
            const list = typed.current;
            if (!list.length) return;
            e.preventDefault();
            if (historyAt.current === -1) draft.current = input;
            const at = Math.max(-1, Math.min(list.length - 1, historyAt.current + (e.key === "ArrowUp" ? 1 : -1)));
            historyAt.current = at;
            setInput(at === -1 ? draft.current : list[at]);
        }
    };

    const onPromptChange = (value: string) => {
        setInput(value);
        historyAt.current = -1;
        const words = value.trim().split(/\s+/);
        setHint(words.length === 1 ? suggest(words[0]).map((s) => `${s}?`) : []);
    };

    const closeDm = (outcome: { sentTo: { name: string; email: string } } | "cancelled") => {
        setDmOpen(false);
        append(
            outcome === "cancelled"
                ? [{ kind: "line", line: [{ text: "Message not sent.", tone: "muted" }] }, { kind: "line", line: [] }]
                : [
                      {
                          kind: "line",
                          line: [
                              { text: "sent  ", tone: "blue", bold: true },
                              { text: ENDING_COPY.form.sent(outcome.sentTo.name, outcome.sentTo.email), tone: "ink" },
                          ],
                      },
                      { kind: "line", line: [] },
                  ],
        );
    };

    const onKeys = (e: KeyboardEvent<HTMLDivElement>) => {
        if (e.key === "Escape" && !e.defaultPrevented) {
            e.preventDefault();
            if (dmOpen) closeDm("cancelled");
            else onClose();
            return;
        }
        // Keep Tab inside the sheet while it's open, from the sheet itself too (where a
        // click on its paper or head leaves the focus).
        if (e.key === "Tab" && !e.defaultPrevented) {
            const items = Array.from(rootRef.current?.querySelectorAll<HTMLElement>(FOCUSABLE) ?? []).filter(
                (el) => el.offsetParent !== null,
            );
            if (!items.length) return;
            const first = items[0];
            const last = items[items.length - 1];
            const at = document.activeElement;
            if (e.shiftKey && (at === first || at === rootRef.current)) {
                e.preventDefault();
                last.focus();
            } else if (!e.shiftKey && (at === last || at === rootRef.current)) {
                e.preventDefault();
                first.focus();
            }
        }
    };

    // A click on the paper puts you back at the prompt (not when selecting text or using a control).
    const onPaperClick = (e: MouseEvent<HTMLDivElement>) => {
        if (dmOpen || (e.target as HTMLElement).closest("a, button, input, textarea")) return;
        if (window.getSelection()?.isCollapsed === false) return;
        promptRef.current?.focus();
    };

    return (
        <div
            ref={backdropRef}
            className="term-backdrop"
            onMouseDown={(e) => {
                if (e.target === e.currentTarget) onClose();
            }}
        >
            {/* Focusable itself (not in the tab order), so a click on its paper or head
                keeps the focus in here, where Esc and the Tab trap still answer. */}
            <div
                ref={rootRef}
                role="dialog"
                aria-modal="true"
                aria-labelledby={titleId}
                className="term"
                tabIndex={-1}
                onKeyDown={onKeys}
            >
                <div className="term-head">
                    <p id={titleId} className="t-label t-label-ink">
                        Terminal
                        <span className="t-slash" aria-hidden="true">
                            /
                        </span>
                        <span className="term-path">~/sarthak</span>
                    </p>
                    <button
                        type="button"
                        className="term-close"
                        onClick={onClose}
                        // Mid-send it stays put (TerminalHost won't close): the message may
                        // already be on its way, and its outcome prints here.
                        aria-disabled={sending || undefined}
                        title={sending ? "Sending your message…" : undefined}
                    >
                        <kbd className="term-kbd" aria-hidden="true">
                            Esc
                        </kbd>
                        Close
                        <svg aria-hidden="true" width="12" height="12" viewBox="0 0 12 12">
                            <path d="M1.5 1.5l9 9M10.5 1.5l-9 9" stroke="currentColor" strokeWidth="2" strokeLinecap="square" />
                        </svg>
                    </button>
                </div>

                <div ref={scrollRef} className="term-paper" data-lenis-prevent onClick={onPaperClick}>
                    <div ref={sheetRef}>
                        <div className="term-feed" role="log" aria-live="polite" aria-label="Terminal output">
                            {entries.map((e) =>
                                e.kind === "input" ? (
                                    <p key={e.id} className="term-line term-echo">
                                        <Prompt />
                                        {e.text}
                                    </p>
                                ) : (
                                    <p key={e.id} className="term-line" data-error={e.error ? "" : undefined}>
                                        {e.line.length ? <Segments line={e.line} /> : " "}
                                    </p>
                                ),
                            )}
                        </div>

                        {dmOpen ? (
                            <TerminalDm defaultName={visitor?.name ?? ""} onDone={closeDm} onSending={sendingNow} />
                        ) : (
                            <form className="term-line term-prompt" onSubmit={submit}>
                                <label htmlFor={`${titleId}-cmd`}>
                                    <Prompt />
                                    <span className="sr-only">Command</span>
                                </label>
                                <input
                                    ref={promptRef}
                                    id={`${titleId}-cmd`}
                                    {...{ [TERMINAL_PROMPT_ATTR]: "" }}
                                    className="term-input"
                                    value={input}
                                    onChange={(e) => onPromptChange(e.target.value)}
                                    onKeyDown={onPromptKeys}
                                    readOnly={busy}
                                    aria-busy={busy}
                                    autoComplete="off"
                                    autoCapitalize="none"
                                    autoCorrect="off"
                                    spellCheck={false}
                                    enterKeyHint="send"
                                />
                            </form>
                        )}
                        {hint.length > 0 && !dmOpen && (
                            <p className="term-line term-hint">
                                {hint.join("  ")}
                            </p>
                        )}
                    </div>
                </div>

                <p className="term-foot t-label" aria-hidden="true">
                    <span>Tab completes</span>
                    <span>↑↓ history</span>
                    <span>
                        <b>dm</b> writes to me
                    </span>
                    <span>
                        <kbd className="term-kbd">Esc</kbd> or <kbd className="term-kbd">`</kbd> closes
                    </span>
                </p>
            </div>
        </div>
    );
}

function Prompt() {
    return (
        <span className="term-ps1" aria-hidden="true">
            <span className="term-path">~</span> <span className="term-dollar">$</span>{" "}
        </span>
    );
}

function Segments({ line }: { line: Line }) {
    return (
        <>
            {line.map((s, i) =>
                s.href ? (
                    <a
                        key={i}
                        href={s.href}
                        className="term-link"
                        data-tone={s.tone}
                        {...(s.download
                            ? { download: true }
                            : s.href.startsWith("http")
                              ? { target: "_blank", rel: "noopener noreferrer" }
                              : {})}
                    >
                        {s.text}
                    </a>
                ) : (
                    <span key={i} data-tone={s.tone} className={s.bold ? "term-b" : undefined}>
                        {s.text}
                    </span>
                ),
            )}
        </>
    );
}

/** `dm`: the message form, printed into the feed. Sends through lib/dm.ts. */
function TerminalDm({
    defaultName,
    onDone,
    onSending,
}: {
    defaultName: string;
    onDone: (outcome: { sentTo: { name: string; email: string } } | "cancelled") => void;
    onSending: (sending: boolean) => void;
}) {
    const id = useId();
    const [name, setName] = useState(defaultName);
    const [email, setEmail] = useState("");
    const [message, setMessage] = useState("");
    const [trap, setTrap] = useState("");
    const [sending, setSendingState] = useState(false);
    const setSending = (on: boolean) => {
        setSendingState(on);
        onSending(on);
    };
    const [error, setError] = useState<{ field?: DmField; text: string } | null>(null);
    // A field's complaint goes as soon as that field is edited (as in the form at the end).
    const edited = (field: DmField) => {
        if (error?.field === field) setError(null);
    };
    const nameRef = useRef<HTMLInputElement>(null);
    const emailRef = useRef<HTMLInputElement>(null);
    const messageRef = useRef<HTMLTextAreaElement>(null);
    const focusField = (f: DmField) => ({ name: nameRef, email: emailRef, message: messageRef })[f].current?.focus();

    useEffect(() => {
        (defaultName ? emailRef : nameRef).current?.focus();
        // eslint-disable-next-line react-hooks/exhaustive-deps -- first field once, on open
    }, []);

    const send = async (e: FormEvent) => {
        e.preventDefault();
        if (sending) return;
        const checked = validateDm({ name, email, message });
        if (!checked.ok) {
            setError({ field: checked.field, text: checked.error });
            focusField(checked.field);
            return;
        }
        setError(null);
        setSending(true);
        const r = await sendDm({ name, email, message, honeypot: trap }, { source: "terminal" });
        setSending(false);
        if (r.ok) return onDone({ sentTo: { name: checked.value.name, email: checked.value.email } });
        setError({ field: r.field, text: r.error });
        if (r.field) focusField(r.field);
    };

    const errorId = `${id}-error`;
    const invalid = (f: DmField) => (error?.field === f ? { "aria-invalid": true, "aria-describedby": errorId } : {});

    return (
        <form
            className="term-dm"
            onSubmit={send}
            noValidate
            aria-label="Message to Sarthak"
            // Mid-send, Esc can't cancel: the message may already be on its way.
            onKeyDown={(e) => {
                if (e.key === "Escape" && sending) e.preventDefault();
            }}
        >
            <label className="term-field">
                <span className="term-key">name</span>
                <input
                    ref={nameRef}
                    className="term-input"
                    value={name}
                    onChange={(e) => {
                        setName(e.target.value);
                        edited("name");
                    }}
                    maxLength={DM_LIMITS.name}
                    autoComplete="name"
                    readOnly={sending}
                    {...invalid("name")}
                />
            </label>
            <label className="term-field">
                <span className="term-key">email</span>
                <input
                    ref={emailRef}
                    className="term-input"
                    type="email"
                    inputMode="email"
                    value={email}
                    onChange={(e) => {
                        setEmail(e.target.value);
                        edited("email");
                    }}
                    maxLength={DM_LIMITS.email}
                    autoComplete="email"
                    autoCapitalize="none"
                    spellCheck={false}
                    readOnly={sending}
                    {...invalid("email")}
                />
            </label>
            <label className="term-field term-field-msg">
                <span className="term-key">message</span>
                <textarea
                    ref={messageRef}
                    className="term-input"
                    rows={4}
                    value={message}
                    onChange={(e) => {
                        setMessage(e.target.value);
                        edited("message");
                    }}
                    maxLength={DM_LIMITS.messageMax}
                    readOnly={sending}
                    {...invalid("message")}
                />
            </label>
            <div aria-hidden="true" className="dm-trap">
                <label>
                    Leave this empty
                    <input name="_gotcha" tabIndex={-1} autoComplete="off" value={trap} onChange={(e) => setTrap(e.target.value)} />
                </label>
            </div>

            {error && (
                <p id={errorId} className="term-line" data-error="" role="alert">
                    <span data-tone="orange">{error.text}</span>
                    {!error.field && (
                        <>
                            {" "}
                            <span data-tone="soft">{ENDING_COPY.form.fallback}</span>{" "}
                            <a className="term-link" data-tone="blue" href={`mailto:${SITE_CONFIG.email}`}>
                                {SITE_CONFIG.email}
                            </a>
                        </>
                    )}
                </p>
            )}

            <div className="term-dm-actions">
                <button type="submit" className="term-btn" aria-disabled={sending} aria-busy={sending}>
                    {sending ? "Sending…" : "Send"}
                </button>
                <button type="button" className="term-btn term-btn-quiet" onClick={() => !sending && onDone("cancelled")} aria-disabled={sending}>
                    Cancel
                </button>
                <span className="term-count" aria-hidden="true">
                    {message.length}/{DM_LIMITS.messageMax}
                </span>
            </div>
        </form>
    );
}
