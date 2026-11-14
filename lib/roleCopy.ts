import { CHAPTER_COPY, type ChapterCopy } from "./chapterCopy";
import { footFor, type Foot } from "./chapterFeet";
import type { ChapterId, Role } from "./roles";

// Everything in a chapter that changes with the reader's role, for every role: the
// framing (lib/chapterCopy) and the running foot (lib/chapterFeet). The server renders
// the explorer's and puts nothing else in the page's first payload; this module is
// loaded on demand (components/chapters/roleCopyStore) once a role other than the
// explorer's is in play, or on idle after the page has loaded.

export function framing(id: ChapterId, role: Role): ChapterCopy {
    return CHAPTER_COPY[id][role];
}

export function foot(id: ChapterId, role: Role): Foot | null {
    return footFor(id, role);
}
