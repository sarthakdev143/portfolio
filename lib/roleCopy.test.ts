import { describe, expect, it } from "vitest";
import { CHAPTER_COPY } from "./chapterCopy";
import { foot, framing } from "./roleCopy";
import { CHAPTER_ORDER, ROLES } from "./roles";

const chapters = CHAPTER_ORDER.explorer;

describe("roleCopy (the copy loaded on demand)", () => {
    it("has every chapter's framing for every role", () => {
        for (const id of chapters) for (const { id: role } of ROLES) expect(framing(id, role)).toBe(CHAPTER_COPY[id][role]);
    });

    it("gives explorers and founders no running foot (so the server HTML has none)", () => {
        for (const id of chapters) {
            expect(foot(id, "explorer")).toBeNull();
            expect(foot(id, "founder")).toBeNull();
        }
    });

    it("gives recruiters the resume under every chapter", () => {
        for (const id of chapters) {
            const f = foot(id, "recruiter");
            expect(f?.links).toHaveLength(1);
            expect(f?.links[0]).toMatchObject({ mark: "↓", download: true });
        }
    });

    it("gives engineers the code under every build, not under career or origins", () => {
        for (const id of chapters) {
            const f = foot(id, "engineer");
            if (id === "career" || id === "origins") expect(f).toBeNull();
            else expect(f?.links.some((l) => l.href.includes("github.com"))).toBe(true);
        }
        // Downbeat's repo is private: its code link is the live app, and it says so.
        const downbeat = foot("downbeat", "engineer");
        expect(downbeat?.note).toBeTruthy();
        expect(downbeat?.links[0].href).toMatch(/vercel\.app/);
    });
});
