// components/home/Words.tsx
// A line set to rise into place word by word when its chapter arrives ([data-in] on the
// section, set by the lake). Each word sits in its own mask; --i staggers them.
import { Fragment } from "react";
import { keepCaseParts } from "@/lib/casing";

export default function Words({ text, from = 0 }: { text: string; from?: number }) {
    const words = text.split(/\s+/).filter(Boolean);
    // The space between words sits outside each mask: inside an inline-block it collapses.
    return (
        <>
            {words.map((w, i) => (
                <Fragment key={i}>
                    <span className="w">
                        <span style={{ "--i": from + i } as React.CSSProperties}>
                            {keepCaseParts(w).map((part, j) =>
                                j % 2 === 1 ? (
                                    <span key={j} className="keep-case">
                                        {part}
                                    </span>
                                ) : (
                                    part
                                ),
                            )}
                        </span>
                    </span>
                    {i < words.length - 1 ? " " : null}
                </Fragment>
            ))}
        </>
    );
}
