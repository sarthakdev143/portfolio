import { CHAPTER_COPY, type ChapterCopy } from "@/lib/copy";
import { byRole, type ByRole, type ChapterId } from "@/lib/roles";

// A chapter's role framing (lib/copy CHAPTER_COPY), regrouped for the role islands in
// RoleCopy.tsx: each island takes one part, every role's version of it. Server-side
// only, so CHAPTER_COPY never ships in the page's JavaScript.

export type RoleFraming = { [K in keyof ChapterCopy]: ByRole<ChapterCopy[K]> };

export function framingFor(id: ChapterId): RoleFraming {
    const c = CHAPTER_COPY[id];
    return {
        kicker: byRole((r) => c[r].kicker),
        headline: byRole((r) => c[r].headline),
        hook: byRole((r) => c[r].hook),
        proof: byRole((r) => c[r].proof),
    };
}
