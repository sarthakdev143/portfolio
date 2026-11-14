import type { ChapterId } from "@/lib/roles";
import { RoleFoot } from "./RoleFoot";

// The running foot under a chapter, by role (lib/chapterFeet): a resume for recruiters,
// code for engineers, nothing for founders and explorers. The server's HTML is the
// explorer's, so it has none; RoleFoot prints the reader's once a role is picked.

export default function ChapterFooter({ id }: { id: ChapterId }) {
    return <RoleFoot id={id} />;
}
