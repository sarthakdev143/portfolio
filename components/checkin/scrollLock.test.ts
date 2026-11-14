import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { setLenis, type LenisLike } from "@/lib/lenis";
import { inertOutside, lockPageScroll, settleFocus } from "./scrollLock";

// The check-in and the terminal can be up at once, and close in either order. These
// run the holds against a stand-in page (vitest runs in node, with no DOM).

class FakeElement {
    inert = false;
    isConnected = true;
    children: FakeElement[] = [];
    focusable = true;
    constructor(public name: string) {}
    contains(other: unknown): boolean {
        return other === this || this.children.some((c) => c.contains(other));
    }
    focus() {
        if (this.focusable && !this.inert && this.isConnected) doc.activeElement = this;
    }
}

const doc = {
    activeElement: null as FakeElement | null,
    documentElement: { style: { overflow: "", scrollbarGutter: "" } },
    body: new FakeElement("body"),
    querySelector: (selector: string) => (selector === "main" ? main : selector.includes("dialog") ? openDialog : null),
};

let header: FakeElement, main: FakeElement, footer: FakeElement, terminal: FakeElement, checkin: FakeElement;
let openDialog: FakeElement | null;

beforeEach(() => {
    header = new FakeElement("header");
    main = new FakeElement("main");
    footer = new FakeElement("footer");
    terminal = new FakeElement("terminal");
    checkin = new FakeElement("checkin");
    openDialog = null;
    doc.body = new FakeElement("body");
    doc.body.children = [header, main, footer];
    doc.activeElement = doc.body;
    doc.documentElement.style = { overflow: "", scrollbarGutter: "" };
    vi.stubGlobal("document", doc);
    vi.stubGlobal("HTMLElement", FakeElement);
});

afterEach(() => {
    vi.unstubAllGlobals();
    setLenis(null);
});

function fakeLenis() {
    const lenis = { stop: vi.fn(), start: vi.fn(), resize: vi.fn(), scrollTo: vi.fn(), on: vi.fn(), off: vi.fn() };
    setLenis(lenis as LenisLike);
    return lenis;
}

const style = () => ({ ...doc.documentElement.style });
const LOCKED = { overflow: "hidden", scrollbarGutter: "stable" };
const FREE = { overflow: "", scrollbarGutter: "" };

describe("lockPageScroll", () => {
    it("holds the page and lets it go", () => {
        const lenis = fakeLenis();
        const release = lockPageScroll();
        expect(style()).toEqual(LOCKED);
        expect(lenis.stop).toHaveBeenCalledTimes(1);
        release();
        expect(style()).toEqual(FREE);
        expect(lenis.start).toHaveBeenCalledTimes(1);
    });

    for (const order of ["first-in, first-out", "last-in, first-out"] as const) {
        it(`stays held until the last of two holds goes (${order})`, () => {
            const lenis = fakeLenis();
            const terminalHold = lockPageScroll();
            const checkinHold = lockPageScroll();
            const [first, second] = order === "first-in, first-out" ? [terminalHold, checkinHold] : [checkinHold, terminalHold];
            first();
            expect(style()).toEqual(LOCKED);
            expect(lenis.start).not.toHaveBeenCalled();
            second();
            expect(style()).toEqual(FREE);
            expect(lenis.stop).toHaveBeenCalledTimes(1);
            expect(lenis.start).toHaveBeenCalledTimes(1);
        });
    }

    it("counts a release once, however often it's called", () => {
        const a = lockPageScroll();
        const b = lockPageScroll();
        a();
        a();
        expect(style()).toEqual(LOCKED);
        b();
        expect(style()).toEqual(FREE);
    });

    it("puts back what the page had before", () => {
        doc.documentElement.style = { overflow: "clip", scrollbarGutter: "auto" };
        const a = lockPageScroll();
        const b = lockPageScroll();
        a();
        b();
        expect(style()).toEqual({ overflow: "clip", scrollbarGutter: "auto" });
        // …and a later hold starts from the page as it is then.
        lockPageScroll()();
        expect(style()).toEqual({ overflow: "clip", scrollbarGutter: "auto" });
    });
});

/** A stand-in element, where the code takes a real one. */
const node = (el: FakeElement) => el as unknown as Node;
const inertOf = () => Object.fromEntries([header, main, footer, terminal, checkin].map((el) => [el.name, el.inert]));

describe("inertOutside", () => {
    it("makes everything but the sheet inert, and gives it back", () => {
        doc.body.children = [header, main, footer, checkin];
        const release = inertOutside(node(checkin));
        expect(inertOf()).toMatchObject({ header: true, main: true, footer: true, checkin: false });
        release();
        expect(inertOf()).toMatchObject({ header: false, main: false, footer: false, checkin: false });
    });

    it("keeps a sheet nested inside a body child out of it", () => {
        const portal = new FakeElement("portal");
        portal.children = [terminal];
        doc.body.children = [header, main, portal];
        const release = inertOutside(node(terminal));
        expect(portal.inert).toBe(false);
        expect(main.inert).toBe(true);
        release();
        expect(main.inert).toBe(false);
    });

    for (const order of ["terminal first", "check-in first"] as const) {
        it(`keeps the page inert until both sheets have gone (the terminal, then the check-in over it; ${order} to close)`, () => {
            doc.body.children = [header, main, footer, terminal];
            const releaseTerminal = inertOutside(node(terminal));
            doc.body.children = [header, main, footer, terminal, checkin];
            const releaseCheckin = inertOutside(node(checkin));
            // Under the check-in, the terminal is out of reach too.
            expect(inertOf()).toMatchObject({ header: true, main: true, footer: true, terminal: true, checkin: false });

            if (order === "terminal first") {
                releaseTerminal();
                doc.body.children = [header, main, footer, checkin];
                expect(inertOf()).toMatchObject({ header: true, main: true, footer: true, checkin: false });
                releaseCheckin();
            } else {
                releaseCheckin();
                doc.body.children = [header, main, footer, terminal];
                // The terminal is the sheet now: back in reach, the page still not.
                expect(inertOf()).toMatchObject({ header: true, main: true, footer: true, terminal: false });
                releaseTerminal();
            }
            expect(inertOf()).toMatchObject({ header: false, main: false, footer: false, terminal: false, checkin: false });
        });
    }

    it("leaves inert what was inert before any sheet", () => {
        footer.inert = true;
        doc.body.children = [header, main, footer, checkin];
        const a = inertOutside(node(checkin));
        const b = inertOutside(node(checkin));
        a();
        b();
        expect(footer.inert).toBe(true);
        expect(main.inert).toBe(false);
    });

    it("counts a release once, however often it's called", () => {
        doc.body.children = [header, main, terminal];
        const a = inertOutside(node(terminal));
        const b = inertOutside(node(terminal));
        a();
        a();
        expect(main.inert).toBe(true);
        b();
        expect(main.inert).toBe(false);
    });
});

describe("settleFocus", () => {
    it("lands in <main>, not on <body>, when the sheet took the focus with it", () => {
        settleFocus(doc.body as unknown as Element);
        expect(doc.activeElement).toBe(main);
        doc.activeElement = doc.body;
        settleFocus(null);
        expect(doc.activeElement).toBe(main);
    });

    it("goes back where it was before the sheet, if that's still there", () => {
        const button = new FakeElement("button");
        settleFocus(button as unknown as Element);
        expect(doc.activeElement).toBe(button);
    });

    it("skips a place that's gone, or out of reach", () => {
        const gone = new FakeElement("gone");
        gone.isConnected = false;
        settleFocus(gone as unknown as Element);
        expect(doc.activeElement).toBe(main);
    });

    it("goes into a sheet still open when the page is out of reach", () => {
        main.inert = true;
        const button = new FakeElement("button");
        button.inert = true; // inside the inert page
        openDialog = terminal;
        settleFocus(button as unknown as Element);
        expect(doc.activeElement).toBe(terminal);
    });

    it("leaves focus that's already somewhere real", () => {
        const input = new FakeElement("input");
        doc.activeElement = input;
        settleFocus(null);
        expect(doc.activeElement).toBe(input);
    });
});
