// What the terminal easter egg says, as data: pure, so it's tested without a DOM.
// Everything it prints reads from lib/config.ts and lib/copy.ts, so it can't drift
// from the page, and it claims nothing the page doesn't (no invented machine specs).

import { EXPERIENCE_DATA, SITE_CONFIG, SKILLS } from "@/lib/config";
import { FEATURED, MORE_WORK } from "@/lib/dive";
import { OPENING_COPY, firstName } from "@/lib/copy";
import { ROLES, type Role } from "@/lib/roles";

export type Tone = "ink" | "soft" | "muted" | "blue" | "orange";

/** A run of text in one ink; with `href` it's a link. */
export type Seg = { text: string; tone?: Tone; bold?: boolean; href?: string; download?: boolean };
export type Line = Seg[];

export type CommandResult =
    | { kind: "print"; lines: Line[]; error?: boolean }
    | { kind: "clear" }
    | { kind: "exit" }
    | { kind: "dm"; lines: Line[] };

export type Context = {
    visitor: { name: string; role: Role } | null;
    now: Date;
};

const seg = (text: string, tone?: Tone, bold?: boolean): Seg => ({ text, tone, bold });
const link = (text: string, href: string, extra: Partial<Seg> = {}): Seg => ({ text, href, tone: "blue", bold: true, ...extra });
const blank: Line = [];

/** The commands, in the order `help` lists them. */
export const COMMANDS = [
    { name: "about", about: "Who I am, and where I've worked" },
    { name: "projects", about: "Everything I've built that's on this page" },
    { name: "stack", about: "What I build with" },
    { name: "contact", about: "Email, LinkedIn, GitHub" },
    { name: "dm", about: "Write to me from right here" },
    { name: "resume", about: "Download my resume (PDF)" },
    { name: "whoami", about: "Who the site thinks you are" },
    { name: "neofetch", about: "How this site is made" },
    { name: "ls", about: "List what's here" },
    { name: "cat", usage: "cat <file>", about: "Print a file" },
    { name: "echo", usage: "echo <text>", about: "Say it back" },
    { name: "date", about: "Today's date" },
    { name: "clear", about: "Wipe the screen" },
    { name: "exit", about: "Close the terminal (or press Esc, or `)" },
] as const;

export type CommandName = (typeof COMMANDS)[number]["name"];
const NAMES: readonly string[] = COMMANDS.map((c) => c.name);

const FILES = ["about.txt", "contact.txt", "colophon.txt", "resume.pdf"] as const;

export const WELCOME: Line[] = [
    [seg("You found the terminal.", "ink", true)],
    [seg("Type ", "soft"), seg("help", "blue", true), seg(" to see what it does, or ", "soft"), seg("projects", "blue", true), seg(" to start.", "soft")],
    blank,
];

function help(): Line[] {
    const width = Math.max(...COMMANDS.map((c) => ("usage" in c ? c.usage : c.name).length)) + 3;
    return [
        [seg("Commands", "ink", true)],
        ...COMMANDS.map((c) => [seg("  "), seg(("usage" in c ? c.usage : c.name).padEnd(width), "blue", true), seg(c.about, "soft")]),
        blank,
        [seg("Tab completes a command, ↑ and ↓ walk back through what you typed.", "muted")],
    ];
}

function about(): Line[] {
    return [
        [seg(SITE_CONFIG.name, "ink", true)],
        [seg("Full-stack & AI engineer · ", "soft"), seg(SITE_CONFIG.location, "soft")],
        [seg(OPENING_COPY.proof[1], "soft")],
        blank,
        [seg("Work, newest first", "muted")],
        ...EXPERIENCE_DATA.map((x) => [
            seg("  "),
            seg(x.role, "ink", true),
            seg(` · ${x.company}`, "soft"),
            seg(` · ${x.period}`, "muted"),
        ]),
    ];
}

/** Where a project lives: its own page if it has one, else its first link. */
const ABS = (href: string) => (href.startsWith("http") ? href : `${SITE_CONFIG.url}${href}`);

/** A line that fits a terminal: cut at a word, with an ellipsis. */
function fit(text: string, max: number) {
    if (text.length <= max) return text;
    const cut = text.slice(0, max - 1);
    return cut.slice(0, cut.lastIndexOf(" ")) + "…";
}

/** Every project, in the page's order: the featured four, then the rest. */
export function projectLines(): Line[] {
    const all = [
        ...FEATURED.map((p) => ({ name: p.name, href: ABS(p.links[0].href), note: `${p.kind} · ${p.proof[0]}` })),
        ...MORE_WORK.map((m) => ({ name: m.name, href: ABS(m.href), note: m.what })),
    ];
    return [
        [seg(`Projects (${all.length})`, "ink", true)],
        ...all.flatMap((p, i) => [
            [seg(`  ${String(i + 1).padStart(2, "0")}  `, "orange", true), link(p.name, p.href)],
            [seg("      "), seg(fit(p.note, 72), "soft")],
        ]),
        blank,
        [seg("The full stories are on the page. Close this and keep scrolling.", "muted")],
    ];
}

function stack(): Line[] {
    const width = Math.max(...SKILLS.map((s) => s.category.length)) + 3;
    return [
        [seg("Stack", "ink", true)],
        ...SKILLS.map((s) => [seg("  "), seg(s.category.padEnd(width), "blue", true), seg(s.items.slice(0, 6).join(" · "), "soft")]),
    ];
}

function contact(): Line[] {
    const li = SITE_CONFIG.socials.linkedin;
    const gh = SITE_CONFIG.socials.github;
    return [
        [seg("  Email     ", "muted"), link(SITE_CONFIG.email, `mailto:${SITE_CONFIG.email}`)],
        [seg("  LinkedIn  ", "muted"), link(li.replace(/^https?:\/\/(www\.)?/, ""), li)],
        [seg("  GitHub    ", "muted"), link(gh.replace(/^https?:\/\/(www\.)?/, ""), gh)],
        blank,
        [seg("Or type ", "soft"), seg("dm", "blue", true), seg(" to write to me from here.", "soft")],
    ];
}

function resume(): Line[] {
    return [[seg("Here it is: ", "soft"), link("Sarthak_Parulekar_Resume.pdf", SITE_CONFIG.resumePath, { download: true })]];
}

function whoami(ctx: Context): Line[] {
    if (!ctx.visitor) return [[seg("guest", "ink", true)], [seg("You haven't signed the visitor log on this browser.", "muted")]];
    const role = ROLES.find((r) => r.id === ctx.visitor!.role)?.label ?? ctx.visitor.role;
    return [[seg(firstName(ctx.visitor.name).toLowerCase() || "guest", "ink", true)], [seg(`Browsing as: ${role}`, "muted")]];
}

/** A crosshair, the lake's HUD mark, beside the facts of how the site is made. */
const MARK = ["     |     ", "  .--+--.  ", " /   |   \\ ", "-+---+---+-", " \\   |   / ", "  '--+--'  ", "     |     "];

/** How the site is made: true facts only (package.json, layout.tsx, globals.css). */
export const COLOPHON: [string, string][] = [
    ["Site", SITE_CONFIG.url.replace(/^https?:\/\//, "")],
    ["Built with", "Next.js 16, React 19, TypeScript"],
    ["Styled with", "Tailwind CSS 4"],
    ["Motion", "Lenis"],
    ["3D", "three.js, one scroll-driven dive; the opening film rendered in Blender"],
    ["Type", "Instrument Sans, IBM Plex Mono"],
    ["Light", "the sea, from the surface down"],
    ["Hosted on", "Vercel"],
];

function neofetch(): Line[] {
    const width = Math.max(...COLOPHON.map(([k]) => k.length)) + 2;
    const rows = Math.max(MARK.length, COLOPHON.length);
    return Array.from({ length: rows }, (_, i) => {
        const fact = COLOPHON[i];
        return [
            seg(MARK[i] ?? " ".repeat(MARK[0].length), i % 2 ? "orange" : "blue", true),
            seg("   "),
            ...(fact ? [seg(fact[0].padEnd(width), "blue", true), seg(fact[1], "soft")] : []),
        ];
    });
}

function ls(): Line[] {
    return [[seg("projects/", "blue", true), seg("  "), ...FILES.flatMap((f) => [seg(f, f.endsWith(".pdf") ? "ink" : "soft", f.endsWith(".pdf")), seg("  ")])]];
}

function cat(arg: string): CommandResult {
    const file = arg.trim().toLowerCase();
    switch (file) {
        case "about.txt":
            return { kind: "print", lines: about() };
        case "contact.txt":
            return { kind: "print", lines: contact() };
        case "colophon.txt":
            return { kind: "print", lines: COLOPHON.map(([k, v]) => [seg(`${k}: `, "muted"), seg(v, "soft")]) };
        case "resume.pdf":
            return { kind: "print", lines: [[seg("That's a PDF. Try ", "soft"), seg("resume", "blue", true), seg(" to download it.", "soft")]] };
        case "projects":
        case "projects/":
            return { kind: "print", lines: [[seg("cat: projects/ is a folder. Try ", "soft"), seg("projects", "blue", true), seg(".", "soft")]] };
        case "":
            return { kind: "print", lines: [[seg("cat needs a file. Try ", "soft"), seg("ls", "blue", true), seg(".", "soft")]], error: true };
        default:
            return { kind: "print", lines: [[seg(`cat: ${file}: no such file`, "orange")]], error: true };
    }
}

function levenshtein(a: string, b: string): number {
    const dp = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array<number>(b.length).fill(0)]);
    for (let j = 1; j <= b.length; j++) dp[0][j] = j;
    for (let i = 1; i <= a.length; i++)
        for (let j = 1; j <= b.length; j++)
            dp[i][j] = a[i - 1] === b[j - 1] ? dp[i - 1][j - 1] : 1 + Math.min(dp[i - 1][j], dp[i][j - 1], dp[i - 1][j - 1]);
    return dp[a.length][b.length];
}

/** Commands close to a mistyped one, nearest first. */
export function suggest(word: string): string[] {
    const w = word.trim().toLowerCase();
    if (w.length < 2 || NAMES.includes(w)) return [];
    return NAMES.filter((c) => levenshtein(w, c) <= 2)
        .sort((a, b) => levenshtein(w, a) - levenshtein(w, b))
        .slice(0, 3);
}

/** Tab: the one command a prefix names, or as far as the candidates agree, or the list. */
export function complete(partial: string): { value: string; options: string[] } {
    const p = partial.trim().toLowerCase();
    if (!p || /\s/.test(p)) return { value: partial, options: [] };
    const matches = NAMES.filter((c) => c.startsWith(p));
    if (matches.length === 0) return { value: partial, options: [] };
    if (matches.length === 1) return { value: `${matches[0]} `, options: [] };
    let prefix = matches[0];
    for (const m of matches) while (!m.startsWith(prefix)) prefix = prefix.slice(0, -1);
    return prefix.length > p.length ? { value: prefix, options: [] } : { value: partial, options: matches };
}

function notFound(cmd: string): Line[] {
    const near = suggest(cmd);
    return [
        [seg(`${cmd}: command not found`, "orange")],
        near.length
            ? [seg("Did you mean ", "soft"), ...near.flatMap((s, i) => [seg(s, "blue", true), seg(i < near.length - 1 ? ", " : "?", "soft")])]
            : [seg("Type ", "soft"), seg("help", "blue", true), seg(" for the list.", "soft")],
    ];
}

/** Runs one line typed at the prompt. */
export function run(input: string, ctx: Context): CommandResult {
    const trimmed = input.trim();
    const [head = ""] = trimmed.split(/\s+/);
    const cmd = head.toLowerCase();
    const arg = trimmed.slice(head.length).trim();

    switch (cmd) {
        case "help":
        case "?":
            return { kind: "print", lines: help() };
        case "about":
            return { kind: "print", lines: about() };
        case "projects":
            return { kind: "print", lines: projectLines() };
        case "stack":
            return { kind: "print", lines: stack() };
        case "contact":
            return { kind: "print", lines: contact() };
        case "dm":
            return {
                kind: "dm",
                lines: [[seg("A message to my inbox. ", "ink", true), seg("Fill it in, then press Send.", "muted")]],
            };
        case "resume":
            return { kind: "print", lines: resume() };
        case "whoami":
            return { kind: "print", lines: whoami(ctx) };
        case "neofetch":
            return { kind: "print", lines: neofetch() };
        case "ls":
            return { kind: "print", lines: ls() };
        case "cat":
            return cat(arg);
        case "echo":
            return { kind: "print", lines: [[seg(arg, "ink")]] };
        case "date":
            return {
                kind: "print",
                lines: [[seg(ctx.now.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric" }), "ink")]],
            };
        case "sudo":
            return { kind: "print", lines: [[seg("Nice try. This terminal only prints.", "soft")]], error: true };
        case "clear":
            return { kind: "clear" };
        case "exit":
        case "quit":
            return { kind: "exit" };
        default:
            return { kind: "print", lines: notFound(cmd), error: true };
    }
}

/** The text of a line, for tests and copy checks. */
export const plain = (line: Line) => line.map((s) => s.text).join("");
