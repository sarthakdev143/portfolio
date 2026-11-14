"use client";

import type { ChapterCopy } from "@/lib/chapterCopy";
import { chapterNo, type ChapterId } from "@/lib/roles";
import { useRole } from "@/components/role/RoleProvider";
import { Headline, Kicker, ProofList } from "./Framing";
import { useRoleCopy } from "./roleCopyStore";

// The few things in a chapter that change with the reader's role, as small client
// islands; everything else in a chapter is server-rendered once. The server hands each
// island the explorer's words only (what its HTML shows); the other roles' come from
// lib/roleCopy, loaded on demand (roleCopyStore). RoleProvider applies a new role only
// once that copy is in, so a switch re-prints these in the same commit that re-orders
// the chapters, and RoleSwitch's hold measures the new layout.

/** This chapter's framing part for the reader: the explorer's (from the server) until
 *  they pick another role. */
function useFraming<K extends keyof ChapterCopy>(id: ChapterId, part: K, explorer: ChapterCopy[K]): ChapterCopy[K] {
    const role = useRole().role ?? "explorer";
    const copy = useRoleCopy();
    if (role === "explorer" || !copy) return explorer;
    return copy.framing(id, role)[part];
}

/** The chapter's two-digit place in the reader's path. */
export function ChapterNo({ id }: { id: ChapterId }) {
    const { role } = useRole();
    return <>{chapterNo(role, id)}</>;
}

export function RoleKicker({ id, explorer, className }: { id: ChapterId; explorer: string; className?: string }) {
    return <Kicker text={useFraming(id, "kicker", explorer)} className={className} />;
}

/** A display headline's words (set inside the chapter's own <h2>). */
export function RoleHeadline({ id, explorer }: { id: ChapterId; explorer: string }) {
    return <Headline text={useFraming(id, "headline", explorer)} />;
}

/** The lede (set inside the server's own paragraph). */
export function RoleText({ id, explorer }: { id: ChapterId; explorer: string }) {
    return <>{useFraming(id, "hook", explorer)}</>;
}

export function RoleProof({ id, explorer, className }: { id: ChapterId; explorer: string[]; className?: string }) {
    return <ProofList items={useFraming(id, "proof", explorer)} className={className} />;
}
