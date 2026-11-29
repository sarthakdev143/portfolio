// components/v2/Statement.tsx
// A beat's statement: a dim lead-in on its own line, then the bright sentence. Every word
// sits in its own mask so it can rise in and leave; the text itself stays whole for
// readers and crawlers (the masks are only spans). Each line carries its index (--l) and
// each word its place in the line (--j): app/home.css staggers by line, then by word, and
// sharpens each line out of a brief blur.

import Cycle from "./ui/Cycle";

/** `cycle`: phrases the line's ending keeps changing between (ui/Cycle); the first is
 *  the line's own ending, the one the page carries. */
type Props = { id: string; as: "h1" | "h2"; lead: string; line: string; cycle?: string[] };

function Words({ text, from = 0 }: { text: string; from?: number }) {
    return (
        <>
            {text
                .split(" ")
                .filter(Boolean)
                .map((w, j) => (
                    <span key={j}>
                        <span className="v2-w">
                            <span style={{ ["--j" as string]: from + j }}>{w}</span>
                        </span>{" "}
                    </span>
                ))}
        </>
    );
}

export function Statement({ id, as: Tag, lead, line, cycle }: Props) {
    return (
        <Tag id={id} className="v2-statement">
            <span className="v2-lead" style={{ ["--l" as string]: 0 }}>
                <Words text={lead} />
            </span>
            <span className="v2-line" style={{ ["--l" as string]: 1 }}>
                {cycle && line.endsWith(cycle[0]) ? (
                    <>
                        <Words text={line.slice(0, -cycle[0].length)} />
                        <span className="v2-w">
                            <span style={{ ["--j" as string]: line.slice(0, -cycle[0].length).split(" ").filter(Boolean).length }}>
                                <Cycle items={cycle} />
                            </span>
                        </span>
                    </>
                ) : (
                    <Words text={line} />
                )}
            </span>
        </Tag>
    );
}
