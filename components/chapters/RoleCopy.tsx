"use client";

import { chapterNo, type ByRole, type ChapterId, type Role } from "@/lib/roles";
import { useRole } from "@/components/role/RoleProvider";
import { Headline, Kicker, ProofList } from "./Framing";

// The few things in a chapter that change with the reader's role, as small client
// islands; everything else in a chapter is server-rendered once. The server hands each
// island every role's words (lib/copy CHAPTER_COPY, as plain strings) and the island
// prints the reader's: the explorer's until they pick, so the server HTML and the first
// client render agree. A switch re-prints them in the same commit that re-orders the
// chapters, so RoleSwitch's hold measures the new layout.

/** The role whose words to print: the explorer's until the visitor picks. */
function useReader(): Role {
    return useRole().role ?? "explorer";
}

/** The chapter's two-digit place in the reader's path. */
export function ChapterNo({ id }: { id: ChapterId }) {
    const { role } = useRole();
    return <>{chapterNo(role, id)}</>;
}

export function RoleKicker({ texts, className }: { texts: ByRole<string>; className?: string }) {
    return <Kicker text={texts[useReader()]} className={className} />;
}

/** A display headline's words (set inside the chapter's own <h2>). */
export function RoleHeadline({ texts }: { texts: ByRole<string> }) {
    return <Headline text={texts[useReader()]} />;
}

/** Running text (set inside the server's own paragraph). */
export function RoleText({ texts }: { texts: ByRole<string> }) {
    return <>{texts[useReader()]}</>;
}

export function RoleProof({ lists, className }: { lists: ByRole<readonly string[]>; className?: string }) {
    return <ProofList items={lists[useReader()]} className={className} />;
}
