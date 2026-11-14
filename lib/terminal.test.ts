import { describe, expect, it } from "vitest";
import { TERMINAL_PROMPT_ATTR, isTextEntry, shouldToggleTerminal, type KeyTarget } from "./terminal";

const el = (tagName: string, extra: Partial<NonNullable<KeyTarget>> = {}): KeyTarget => ({
    tagName,
    hasAttribute: () => false,
    ...extra,
});
const prompt: KeyTarget = { tagName: "INPUT", type: "text", hasAttribute: (n) => n === TERMINAL_PROMPT_ATTR };
const tick = (target: KeyTarget, extra: object = {}) => ({ key: "`", target, ...extra });

describe("isTextEntry", () => {
    it.each([
        ["INPUT", "text"],
        ["INPUT", "email"],
        ["INPUT", "search"],
        ["INPUT", "url"],
        ["INPUT", "password"],
        ["INPUT", "number"],
        ["INPUT", undefined],
        ["TEXTAREA", undefined],
        ["SELECT", undefined],
        ["input", "TEL"],
    ])("treats %s[type=%s] as text entry", (tag, type) => {
        expect(isTextEntry(el(tag, { type }))).toBe(true);
    });

    it.each([
        ["INPUT", "checkbox"],
        ["INPUT", "radio"],
        ["INPUT", "submit"],
        ["INPUT", "range"],
        ["BUTTON", undefined],
        ["A", undefined],
        ["BODY", undefined],
    ])("doesn't treat %s[type=%s] as text entry", (tag, type) => {
        expect(isTextEntry(el(tag, { type }))).toBe(false);
    });

    it("counts contenteditable, and nothing at all as not", () => {
        expect(isTextEntry(el("DIV", { isContentEditable: true }))).toBe(true);
        expect(isTextEntry(null)).toBe(false);
    });
});

describe("shouldToggleTerminal", () => {
    it("toggles on a plain backtick on the page", () => {
        expect(shouldToggleTerminal(tick(el("BODY")))).toBe(true);
        expect(shouldToggleTerminal(tick(el("BUTTON")))).toBe(true);
        expect(shouldToggleTerminal(tick(el("A")))).toBe(true);
        expect(shouldToggleTerminal(tick(null))).toBe(true);
    });

    it("ignores other keys, including the tilde on the same key", () => {
        for (const key of ["~", "'", "Dead", "Escape", "t"]) {
            expect(shouldToggleTerminal({ key, target: el("BODY") })).toBe(false);
        }
    });

    it("leaves a backtick typed into a field alone", () => {
        expect(shouldToggleTerminal(tick(el("INPUT", { type: "text" })))).toBe(false);
        expect(shouldToggleTerminal(tick(el("INPUT", { type: "email" })))).toBe(false);
        expect(shouldToggleTerminal(tick(el("TEXTAREA")))).toBe(false);
        expect(shouldToggleTerminal(tick(el("DIV", { isContentEditable: true })))).toBe(false);
    });

    it("closes from the terminal's own command line, the one field that's exempt", () => {
        expect(shouldToggleTerminal(tick(prompt))).toBe(true);
    });

    it("ignores modified, held, composing or already-handled presses", () => {
        for (const extra of [{ ctrlKey: true }, { metaKey: true }, { altKey: true }, { repeat: true }, { isComposing: true }, { defaultPrevented: true }]) {
            expect(shouldToggleTerminal(tick(el("BODY"), extra))).toBe(false);
            expect(shouldToggleTerminal(tick(prompt, extra))).toBe(false);
        }
    });
});
