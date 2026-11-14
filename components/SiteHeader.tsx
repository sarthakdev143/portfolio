import { SITE_CONFIG } from "@/lib/config";
import RoleSwitch from "@/components/role/RoleSwitch";

// The running head: name, a few jumps, and who the page is set for.

const JUMPS = [
    { href: "#index", label: "Index" },
    { href: "#career", label: "Career" },
    { href: "#contact", label: "Contact" },
];

const [FIRST, ...REST] = SITE_CONFIG.name.split(" ");

export default function SiteHeader() {
    return (
        // Its height is --header-h (globals.css), which the opening's sticky stage reads too.
        <header className="sticky top-0 z-40 h-(--header-h) border-b-[1.5px] border-ink bg-paper">
            <div className="wrap flex h-full items-center justify-between gap-4">
                {/* Under 360px the full name and the role switch can't share the bar: the
                    first name holds it alone. */}
                <a href="#top" className="t-label t-label-ink shrink-0 whitespace-nowrap hover:text-blue">
                    {FIRST}
                    <span className="max-[359px]:hidden"> {REST.join(" ")}</span>
                </a>
                <nav aria-label="Jump to" className="hidden items-center gap-7 md:flex">
                    {JUMPS.map((j) => (
                        <a key={j.href} href={j.href} className="t-label transition-colors hover:text-ink">
                            {j.label}
                        </a>
                    ))}
                </nav>
                <RoleSwitch />
            </div>
        </header>
    );
}
