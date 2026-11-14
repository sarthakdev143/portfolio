import { SITE_CONFIG } from "@/lib/config";

// The running head on a case study page: the name back to the story, and two jumps
// into it. Plain links (full page loads), so the home page starts the way it always
// does: its opening, scroll timeline and lazy layout all set up from scratch.

const JUMPS = [
    { href: "/#index", label: "All work" },
    { href: "/#contact", label: "Contact" },
];

const [FIRST, ...REST] = SITE_CONFIG.name.split(" ");

export default function CaseHeader() {
    return (
        <header className="sticky top-0 z-40 h-(--header-h) border-b-[1.5px] border-ink bg-paper">
            <div className="wrap flex h-full items-center justify-between gap-4">
                {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- a full load, on purpose (see above) */}
                <a href="/" className="t-label t-label-ink shrink-0 whitespace-nowrap hover:text-blue">
                    {FIRST}
                    <span className="max-[359px]:hidden"> {REST.join(" ")}</span>
                </a>
                <nav aria-label="Site" className="flex items-center gap-5 sm:gap-7">
                    {JUMPS.map((j) => (
                        <a key={j.href} href={j.href} className="t-label transition-colors hover:text-ink">
                            {j.label}
                        </a>
                    ))}
                </nav>
            </div>
        </header>
    );
}
