import { Fragment } from "react";
import { keepCaseParts, splitAccent } from "@/lib/copy";
import { cn } from "@/lib/utils";

// The pieces every chapter sets its role framing with (lib/copy CHAPTER_COPY).

/** Text for a line set in capitals: lowercase brands ("8x") and units ("3 s") keep their case. */
export function Caps({ text }: { text: string }) {
    return (
        <>
            {keepCaseParts(text).map((part, i) =>
                i % 2 === 1 ? (
                    <span key={i} className="normal-case">
                        {part}
                    </span>
                ) : (
                    <Fragment key={i}>{part}</Fragment>
                ),
            )}
        </>
    );
}

/** A display headline with its one *starred* phrase set as the serif accent. */
export function Headline({ text }: { text: string }) {
    const [before, accent, after] = splitAccent(text);
    return (
        <>
            <Caps text={before} />
            {accent && <em className="t-accent">{accent}</em>}
            {after && <Caps text={after} />}
        </>
    );
}

/** The mono kicker set with a headline. */
export function Kicker({ text, className }: { text: string; className?: string }) {
    return (
        <p className={cn("t-label t-label-ink", className)}>
            <Caps text={text} />
        </p>
    );
}

/** Proof lines: mono capitals, each with an orange square. */
export function ProofList({ items, className }: { items: readonly string[]; className?: string }) {
    return (
        <ul aria-label="Proof" className={cn("flex flex-col gap-2.5", className)}>
            {items.map((p) => (
                <li
                    key={p}
                    className="flex items-baseline gap-3 font-mono text-[13px] font-semibold uppercase leading-snug tracking-[0.08em]"
                >
                    <span aria-hidden="true" className="h-2.5 w-2.5 shrink-0 translate-y-px bg-orange" />
                    <span>
                        <Caps text={p} />
                    </span>
                </li>
            ))}
        </ul>
    );
}
