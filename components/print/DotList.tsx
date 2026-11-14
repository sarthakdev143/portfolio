// "Java · Go · Python": items never split across lines, and a line only ever breaks
// after a dot, so no line starts with one.

export default function DotList({ items, dotClassName = "text-orange" }: { items: readonly string[]; dotClassName?: string }) {
    return (
        <>
            {items.map((it, i) => (
                <span key={it}>
                    <span className="whitespace-nowrap">
                        {it}
                        {i < items.length - 1 && (
                            <>
                                {" "}
                                <span aria-hidden="true" className={dotClassName}>
                                    ·
                                </span>
                            </>
                        )}
                    </span>
                    {i < items.length - 1 && " "}
                </span>
            ))}
        </>
    );
}
