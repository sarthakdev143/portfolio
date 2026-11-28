// components/v2/ui/Arrow.tsx
// A link's arrow in its own span, so it can nudge the way it points on hover and focus
// (.v2-go in app/home.css). Hidden from screen readers: the link's words say where it goes.

const GLYPH = { e: "→", w: "←", ne: "↗", se: "↘" } as const;

export function Arrow({ d }: { d: keyof typeof GLYPH }) {
    return (
        <span className="v2-arr" data-arr={d} aria-hidden="true">
            {GLYPH[d]}
        </span>
    );
}
