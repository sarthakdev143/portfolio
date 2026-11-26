import { describe, expect, it } from "vitest";
import { PROJECTS, SITE_CONFIG } from "@/lib/config";
import { COLOPHON, COMMANDS, WELCOME, complete, plain, projectLines, run, suggest, type CommandResult, type Line } from "./commands";

const ctx = { visitor: null, now: new Date("2026-11-14T10:00:00Z") };
const lines = (r: CommandResult): Line[] => ("lines" in r ? r.lines : []);
const text = (r: CommandResult) => lines(r).map(plain).join("\n");

describe("projects", () => {
    it("lists all ten projects, each by its short tagline, linked", () => {
        expect(PROJECTS).toHaveLength(10);
        const out = projectLines();
        for (const p of PROJECTS) {
            const row = out.find((l) => l.some((s) => s.text === p.title));
            expect(row, p.title).toBeDefined();
            expect(row!.find((s) => s.text === p.title)?.href).toBe(p.link);
            expect(out.map(plain).join("\n")).toContain(p.tagline);
        }
        expect(out.filter((l) => l.some((s) => s.href)).length).toBe(10);
    });

    it("never prints the long hooks", () => {
        const all = projectLines().map(plain).join("\n");
        for (const p of PROJECTS) expect(all).not.toContain(p.hook);
        // The longest line stays readable in a terminal.
        for (const l of projectLines()) expect(plain(l).length).toBeLessThanOrEqual(80);
    });

    it("is what the command prints", () => {
        expect(lines(run("projects", ctx))).toEqual(projectLines());
        expect(run("  PROJECTS ", ctx)).toEqual(run("projects", ctx));
    });
});

describe("neofetch", () => {
    it("prints the site's colophon, not invented hardware", () => {
        const out = text(run("neofetch", ctx));
        expect(out).not.toMatch(/MacBook|Apple|M4|Kernel|Uptime|Packages|Resolution|GHz|RAM|SarthakOS/i);
        for (const [k, v] of COLOPHON) {
            expect(out).toContain(k);
            expect(out).toContain(v);
        }
    });

    it("only claims what the repo shows", () => {
        expect(COLOPHON).toContainEqual(["Built with", "Next.js 16, React 19, TypeScript"]);
        expect(COLOPHON).toContainEqual(["Type", "Archivo, Geist Mono"]);
        expect(JSON.stringify(COLOPHON)).not.toMatch(/three\.js|GSAP|JetBrains|riso|halftone/i);
        expect(COLOPHON.find(([k]) => k === "Site")?.[1]).toBe(SITE_CONFIG.url.replace(/^https?:\/\//, ""));
    });
});

describe("resume", () => {
    it("links the PDF as a download", () => {
        const seg = lines(run("resume", ctx)).flat().find((s) => s.href);
        expect(seg).toMatchObject({ href: SITE_CONFIG.resumePath, download: true });
    });
});

describe("contact and about", () => {
    it("reads the addresses from the site config", () => {
        const hrefs = lines(run("contact", ctx)).flat().map((s) => s.href).filter(Boolean);
        expect(hrefs).toEqual([`mailto:${SITE_CONFIG.email}`, SITE_CONFIG.socials.linkedin, SITE_CONFIG.socials.github]);
    });

    it("leaves the 8x number and age to their chapters", () => {
        for (const cmd of ["about", "contact", "stack", "neofetch", "whoami", "help", "ls"]) {
            const out = text(run(cmd, ctx));
            // (React 18/19 in the stack is a version, not an age.)
            expect(out, cmd).not.toMatch(/273|(?<![\w/.])1[78](?![\w/.%])|years old/);
        }
    });
});

describe("voice", () => {
    it("has no exclamation marks anywhere it speaks", () => {
        const all = [
            ...WELCOME.map(plain),
            ...COMMANDS.map((c) => c.about),
            ...[...COMMANDS.map((c) => c.name), "sudo", "nope", "cat nope", "cat", "cat resume.pdf", "whoami"].map((c) => text(run(c, ctx))),
            text(run("whoami", { ...ctx, visitor: { name: "Priya Sharma", role: "founder" } })),
        ].join("\n");
        expect(all).not.toMatch(/!/);
    });
});

describe("whoami", () => {
    it("is a guest until the check-in, then the visitor's first name and role", () => {
        expect(text(run("whoami", ctx))).toMatch(/^guest/);
        expect(text(run("whoami", { ...ctx, visitor: { name: "Priya Sharma", role: "recruiter" } }))).toBe(
            "priya\nBrowsing as: Recruiter / Hiring",
        );
    });
});

describe("run", () => {
    it("knows every command help lists", () => {
        for (const c of COMMANDS) {
            const r = run(c.name, ctx);
            expect(r.kind === "print" && r.error ? c.name : "ok").toBe(c.name === "cat" ? "cat" : "ok");
        }
    });

    it("has the control commands", () => {
        expect(run("clear", ctx)).toEqual({ kind: "clear" });
        expect(run("exit", ctx)).toEqual({ kind: "exit" });
        expect(run("dm", ctx).kind).toBe("dm");
    });

    it("echoes, and suggests for a typo", () => {
        expect(text(run("echo  hello   there", ctx))).toBe("hello   there");
        const r = run("projets", ctx);
        expect(r).toMatchObject({ kind: "print", error: true });
        expect(text(r)).toMatch(/Did you mean projects\?/);
    });
});

describe("suggest and complete", () => {
    it("suggests near commands only", () => {
        expect(suggest("abuot")[0]).toBe("about");
        expect(suggest("zzzzzz")).toEqual([]);
        expect(suggest("help")).toEqual([]);
    });

    it("completes a unique prefix, extends a shared one, lists the rest", () => {
        expect(complete("pro")).toEqual({ value: "projects ", options: [] });
        expect(complete("c")).toEqual({ value: "c", options: ["contact", "cat", "clear"] });
        expect(complete("cl").value).toBe("clear ");
        expect(complete("xyz")).toEqual({ value: "xyz", options: [] });
        expect(complete("cat abo")).toEqual({ value: "cat abo", options: [] });
    });
});
