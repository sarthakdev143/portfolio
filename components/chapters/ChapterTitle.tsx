import type { ReactNode } from "react";
import MaskReveal from "@/components/print/MaskReveal";
import Misregister from "@/components/print/Misregister";

// A chapter's headline, printed as the opening's is: as it comes up the screen it rises
// out of its mask while its blue and orange plates settle into register, in one motion
// with one observer (MaskReveal's `settle` over `manual` plates). The words are in the
// server HTML as they read; without scripts, under reduced motion, and for crawlers,
// the headline simply sits there, plates at rest.

type Props = {
    /** The heading's id: its section is labelled by it. */
    id: string;
    className: string;
    /** Print the misregistered plates (the default). Off for a small headline, where
     *  their resting 1–2px fringe reads as a smear rather than a print: it only rises. */
    plates?: boolean;
    children: ReactNode;
};

export default function ChapterTitle({ id, className, plates = true, children }: Props) {
    return (
        <MaskReveal
            as="h2"
            id={id}
            className={className}
            settle={plates}
            lines={[
                plates ? (
                    <Misregister key="title" manual>
                        {children}
                    </Misregister>
                ) : (
                    children
                ),
            ]}
        />
    );
}
