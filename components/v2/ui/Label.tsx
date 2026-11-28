// components/v2/ui/Label.tsx
// A beat's mono label: the gold number flips up digit by digit in its own masks, and the
// words after it decode (Stage scrambles the [data-decode] span as the beat comes in; the
// number sits outside it, so the scramble never touches it). Real digits, real words:
// everything stays in the HTML.
import type { ReactNode } from "react";

export function Label({ n, children }: { n: string; children: ReactNode }) {
    return (
        <p className="v2-mono v2-label">
            <b className="v2-num">
                {n.split("").map((digit, k) => (
                    <span key={k} className="v2-dg">
                        <span style={{ ["--k" as string]: k }}>{digit}</span>
                    </span>
                ))}
            </b>{" "}
            <span data-decode>{children}</span>
        </p>
    );
}
