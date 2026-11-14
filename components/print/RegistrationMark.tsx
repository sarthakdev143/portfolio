// The printer's registration target: a ring and a crosshair that every plate prints,
// so the inks can be lined up. Used at section seams, on plates, and (Task 6) as the
// preloader that draws itself in.

type Props = {
    size?: number;
    className?: string;
    /** Stroke width in px at the rendered size. */
    stroke?: number;
};

export default function RegistrationMark({ size = 18, className = "", stroke = 1.25 }: Props) {
    // Draw in a 24-unit box; scale the stroke so it stays crisp at any size.
    const sw = (stroke * 24) / size;
    return (
        <svg
            aria-hidden="true"
            width={size}
            height={size}
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth={sw}
            className={className}
        >
            <circle cx="12" cy="12" r="6.5" />
            <circle cx="12" cy="12" r="2.6" fill="currentColor" stroke="none" />
            <path d="M12 0v24M0 12h24" />
        </svg>
    );
}
