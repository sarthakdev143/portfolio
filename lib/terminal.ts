// The terminal easter egg's way in: the backtick key, or the small "terminal" link in
// the footer. Pure rules here (tested); components/terminal/TerminalHost wires them up.

/** The footer link (and anything else) asks for the terminal with this window event. */
export const TERMINAL_EVENT = "sp:terminal";

/** Marks the terminal's own command line: the one field where a backtick closes it. */
export const TERMINAL_PROMPT_ATTR = "data-terminal-prompt";

/** The least of an element the guard needs, so it can be tested without a DOM. */
export type KeyTarget = {
    tagName?: string;
    type?: string;
    isContentEditable?: boolean;
    hasAttribute?: (name: string) => boolean;
} | null;

export type KeyLike = {
    key: string;
    altKey?: boolean;
    ctrlKey?: boolean;
    metaKey?: boolean;
    repeat?: boolean;
    isComposing?: boolean;
    defaultPrevented?: boolean;
    target: KeyTarget;
};

/** Input types you can't type into: a backtick there isn't text. */
const NON_TEXT_INPUTS = new Set(["button", "checkbox", "color", "file", "hidden", "image", "radio", "range", "reset", "submit"]);

/** Whether a key press here would type text (so a backtick belongs to the field, not to us). */
export function isTextEntry(target: KeyTarget): boolean {
    if (!target) return false;
    if (target.isContentEditable) return true;
    const tag = (target.tagName ?? "").toUpperCase();
    if (tag === "TEXTAREA" || tag === "SELECT") return true;
    if (tag === "INPUT") return !NON_TEXT_INPUTS.has((target.type ?? "text").toLowerCase());
    return false;
}

/**
 * Whether a key press should open or close the terminal: a plain backtick, typed
 * outside any text field. The terminal's own command line is the exception, so the
 * same key that opened it closes it again; its message form is not.
 */
export function shouldToggleTerminal(e: KeyLike): boolean {
    if (e.key !== "`") return false;
    if (e.altKey || e.ctrlKey || e.metaKey || e.repeat || e.isComposing || e.defaultPrevented) return false;
    if (e.target?.hasAttribute?.(TERMINAL_PROMPT_ATTR)) return true;
    return !isTextEntry(e.target);
}

/** Opens the terminal from anywhere on the page (the footer link). */
export function openTerminal(): void {
    window.dispatchEvent(new Event(TERMINAL_EVENT));
}
