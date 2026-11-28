// components/v2/Statement.tsx
// A beat's statement: a dim lead-in on its own line, then the bright sentence. Every word
// sits in its own mask so it can rise in and leave; the text itself stays whole for
// readers and crawlers (the masks are only spans). Each line carries its index (--l) and
// each word its place in the line (--j): app/home.css staggers by line, then by word, and
// sharpens each line out of a brief blur.

type Props = { id: string; as: "h1" | "h2"; lead: string; line: string };

function Words({ text }: { text: string }) {
    return (
        <>
            {text.split(" ").map((w, j) => (
                <span key={j}>
                    <span className="v2-w">
                        <span style={{ ["--j" as string]: j }}>{w}</span>
                    </span>{" "}
                </span>
            ))}
        </>
    );
}

export function Statement({ id, as: Tag, lead, line }: Props) {
    return (
        <Tag id={id} className="v2-statement">
            <span className="v2-lead" style={{ ["--l" as string]: 0 }}>
                <Words text={lead} />
            </span>
            <span className="v2-line" style={{ ["--l" as string]: 1 }}>
                <Words text={line} />
            </span>
        </Tag>
    );
}
