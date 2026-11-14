// OSS-Scout's sweep, kept apart from three.js so it can be tested and so nothing here
// costs bundle weight. A magnifier works down a printed page of code; each bug lights up
// as the lens reaches it, is fixed a beat later, and once the last is fixed the pull
// request slides in.
//
// Units are the page's: x = -1 is its left edge and +1 its right, y = -1 its top and +1
// its bottom (reading order). `progress` is the story's, 0 to 1 (the scene maps the
// plate's passage through the viewport onto it).

export type Spot = { x: number; y: number };
export type BugState = "hidden" | "found" | "fixed";

/** How many bugs the lens finds on the page. `lensAt` visits bug i at i / BUGS. */
export const BUGS = 5;
/** How far below a bug's find it is fixed, in progress. */
export const FIX_AFTER = 0.1;
/** Progress past which the pull request slides in: the last bug is fixed here. */
export const PR_AT = 0.9;

/** How far apart the bugs' rows sit, top to bottom. Every page's line pitch divides it,
 *  so each bug sits on a line however finely the page is set. */
const BUG_GAP = 0.27;
/** Where each bug's token is centred across the page: a zig-zag, so the lens sweeps. */
const BUG_X = [-0.2, 0.3, -0.3, 0.3, -0.15];
/** Where the lens comes to rest once the work is done, clear of the pull request: back
 *  over the middle fix, checking it holds. */
const REST: Spot = { x: -0.2, y: 0 };
/** While a bug is being fixed the lens creeps this far along its line, reading it. */
const CREEP = 0.08;
/** How far a move between bugs bows off the straight line. */
const ARC = 0.05;
/** The lens settles at REST by this progress. */
const RESTED = 0.97;
/** A find flares up over this much progress; a fix inks in over the last FADE of it. */
const RISE = 0.025;
const FADE = 0.04;

/** Each bug's spot: its token's centre, on its row. */
export const BUG_SPOTS: readonly Spot[] = BUG_X.map((x, i) => ({ x, y: (i - (BUGS - 1) / 2) * BUG_GAP }));

/** Where code may print across the page: the gutter (line numbers) is to the left. */
export const CODE_LEFT = -0.62;
export const CODE_RIGHT = 0.9;
/** The line numbers' right edge. */
export const GUTTER_RIGHT = -0.72;

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
const smooth = (x: number) => {
    const t = clamp01(x);
    return t * t * (3 - 2 * t);
};
const easeOutCubic = (t: number) => 1 - (1 - clamp01(t)) ** 3;
/** Float slack, so a threshold that is a sum (i / n + 0.1) is met where it reads as met. */
const EPS = 1e-9;

/** Bug `i` of `n` at `progress`: hidden until the lens passes i / n, found from then
 *  (glowing orange), fixed (inked in) FIX_AFTER later. */
export function bugState(progress: number, i: number, n: number): BugState {
    const p = clamp01(progress);
    const at = i / n;
    if (p >= at + FIX_AFTER - EPS) return "fixed";
    return p > at ? "found" : "hidden";
}

/** How hot bug `i`'s orange glow is, 0..1: it flares as the bug is found and cools as the
 *  fix inks in. 0 unless the bug is "found". */
export function bugHeat(progress: number, i: number, n: number): number {
    if (bugState(progress, i, n) !== "found") return 0;
    const p = clamp01(progress);
    const at = i / n;
    return smooth((p - at) / RISE) * (1 - smooth((p - (at + FIX_AFTER - FADE)) / FADE));
}

/** How far bug `i`'s fix has inked in, 0..1: 1 once the bug is "fixed". */
export function bugInk(progress: number, i: number, n: number): number {
    const state = bugState(progress, i, n);
    if (state === "fixed") return 1;
    if (state === "hidden") return 0;
    return smooth((clamp01(progress) - (i / n + FIX_AFTER - FADE)) / FADE);
}

/**
 * Where the lens is looking at `progress` (clamped to [0, 1]): the page point seen
 * through the middle of the glass, within [-1, 1]². It is over bug i at i / BUGS, creeps
 * along that line while the bug is fixed, then moves on to the next on a shallow arc; after
 * the last it comes to rest out of the pull request's way.
 */
export function lensAt(progress: number): Spot {
    const p = clamp01(progress);
    const seg = 1 / BUGS;
    const i = Math.min(BUGS - 1, Math.floor(p / seg));
    const local = p - i * seg;
    const a = BUG_SPOTS[i];
    if (local <= FIX_AFTER) return { x: a.x + CREEP * (local / FIX_AFTER), y: a.y };

    const from = { x: a.x + CREEP, y: a.y };
    const last = i === BUGS - 1;
    const to = last ? REST : BUG_SPOTS[i + 1];
    const span = last ? RESTED - (i * seg + FIX_AFTER) : seg - FIX_AFTER;
    const t = clamp01((local - FIX_AFTER) / span);
    const s = smooth(t);
    const dx = to.x - from.x;
    const dy = to.y - from.y;
    const len = Math.hypot(dx, dy) || 1;
    const bow = ARC * Math.sin(Math.PI * s);
    return { x: from.x + dx * s - (dy / len) * bow, y: from.y + dy * s + (dx / len) * bow };
}

/** How far the pull request has slid in, 0..1: nothing until PR_AT, all the way at 1. */
export function prReveal(progress: number): number {
    return easeOutCubic((clamp01(progress) - PR_AT) / (1 - PR_AT));
}

export type Token = {
    x0: number;
    x1: number;
    /** "ink" prints solid; "soft" in a lighter screen (comments, strings). */
    tone: "ink" | "soft";
    /** Which bug this token is, if it is one. */
    bug?: number;
};
export type CodeLine = { y: number; tokens: Token[] };

/** One indent step, and the space between tokens. */
const INDENT = 0.08;
const GAP = 0.045;
const BUG_LEN = 0.26;
const MIN_TOKEN = 0.06;
/** Rows of code are laid between these, top to bottom. */
const PAGE_SPAN = 0.82;
/** The page's nesting, top to bottom, on the finest grid (one entry per 0.09): an indent
 *  level per line, -1 for a blank line. Coarser pages read it at their own rows. */
const NESTING = [0, 1, 2, 2, 1, -1, 0, 1, 2, 3, 3, 2, 1, -1, 1, 1, 2, 1, 0];
const FINE = PAGE_SPAN / ((NESTING.length - 1) / 2);

/** A fixed jitter in [0, 1) per row and channel, so the page prints the same every visit. */
function jitter(row: number, channel: number): number {
    const s = Math.sin(row * 127.1 + channel * 311.7) * 43758.5453;
    return s - Math.floor(s);
}

/** Tokens from `from` towards `to`, left to right, at most `max` of them. */
function fill(from: number, to: number, row: number, channel: number, max: number): Token[] {
    const out: Token[] = [];
    let x = from;
    for (let k = 0; k < max; k++) {
        const room = to - x;
        if (room < MIN_TOKEN) break;
        // The first token on a line is short, like a keyword; later ones vary.
        const want = k === 0 ? 0.07 + 0.08 * jitter(row, channel + k) : 0.08 + 0.2 * jitter(row, channel + k);
        const len = Math.min(want, room);
        const soft = k > 0 && jitter(row, channel + k + 40) < 0.18;
        out.push({ x0: x, x1: x + len, tone: soft ? "soft" : "ink" });
        x += len + GAP;
    }
    return out;
}

/**
 * The page of code: rows at an even pitch (BUG_GAP / rowsPerBug) down the page, each an
 * indent and a few tokens of varied length; a blank line here and there, the odd comment
 * (one long soft token). Bug i's token is centred on BUG_SPOTS[i], on its row. Abstract on
 * purpose: bars, not source text.
 */
export function codeLines(rowsPerBug: number): CodeLine[] {
    const pitch = BUG_GAP / rowsPerBug;
    const reach = Math.floor(PAGE_SPAN / pitch + EPS);
    const lines: CodeLine[] = [];
    for (let k = -reach; k <= reach; k++) {
        const y = k * pitch;
        const row = k + reach;
        const level = NESTING[Math.min(NESTING.length - 1, Math.max(0, Math.round((y + PAGE_SPAN) / FINE)))];
        const bugIndex = k % rowsPerBug === 0 ? k / rowsPerBug + (BUGS - 1) / 2 : -1;
        const bug = bugIndex >= 0 && bugIndex < BUGS ? bugIndex : -1;

        if (bug >= 0) {
            const spot = BUG_SPOTS[bug];
            const x0 = spot.x - BUG_LEN / 2;
            const x1 = spot.x + BUG_LEN / 2;
            // Indent as the nesting says, but never past the bug.
            const start = CODE_LEFT + INDENT * Math.min(Math.max(0, level), Math.floor((x0 - CODE_LEFT) / INDENT + EPS));
            const before = fill(start, x0 - GAP, row, 1, 2);
            const end = Math.min(CODE_RIGHT, x1 + GAP + 0.1 + 0.45 * jitter(row, 2));
            const after = fill(x1 + GAP, end, row, 3, 2);
            lines.push({ y: spot.y, tokens: [...before, { x0, x1, tone: "ink", bug }, ...after] });
            continue;
        }

        if (level < 0) {
            lines.push({ y, tokens: [] });
            continue;
        }
        const start = CODE_LEFT + INDENT * level;
        if (jitter(row, 5) < 0.12) {
            // A comment: one long, soft line.
            const len = 0.4 + 0.4 * jitter(row, 6);
            lines.push({ y, tokens: [{ x0: start, x1: Math.min(CODE_RIGHT, start + len), tone: "soft" }] });
            continue;
        }
        const end = Math.min(CODE_RIGHT, start + 0.3 + 0.95 * jitter(row, 7));
        lines.push({ y, tokens: fill(start, end, row, 8, 4) });
    }
    return lines;
}
