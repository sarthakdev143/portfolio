// components/home/Cased.tsx
// Text set in capitals, with brands and units kept as written (lib/casing): "8x" and
// "iMerit" stay themselves inside an uppercase kicker.
import { keepCaseParts } from "@/lib/casing";

export default function Cased({ text }: { text: string }) {
    return (
        <>
            {keepCaseParts(text).map((part, i) =>
                i % 2 === 1 ? (
                    <span key={i} className="keep-case">
                        {part}
                    </span>
                ) : (
                    part
                ),
            )}
        </>
    );
}
