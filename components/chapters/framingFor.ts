import { CHAPTER_COPY, type ChapterCopy } from "@/lib/chapterCopy";
import type { ChapterId } from "@/lib/roles";

// The framing the server renders: the explorer's (lib/chapterCopy), which is what the
// HTML shows before a role is picked and what crawlers read. Only these strings go into
// the page's first payload; the other roles' load on demand (roleCopyStore).

export function framingFor(id: ChapterId): ChapterCopy {
    return CHAPTER_COPY[id].explorer;
}
