// app/proto/page.tsx: the particle-morph prototype (spike). Not for search.
import type { Metadata } from "next";
import MorphExperience from "@/components/morph/MorphExperience";

export const metadata: Metadata = {
    title: "Prototype · Sarthak Parulekar",
    robots: { index: false, follow: false },
};

export default function Proto() {
    return <MorphExperience />;
}
