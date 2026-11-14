import { SITE_CONFIG } from "@/lib/config";
import RoleSwitch from "@/components/role/RoleSwitch";

// The running head: name, a few jumps, and who the page is set for.

const JUMPS = [
    { href: "#index", label: "Index" },
    { href: "#career", label: "Career" },
    { href: "#contact", label: "Contact" },
];

export default function SiteHeader() {
    return (
        <header className="sticky top-0 z-40 border-b-[1.5px] border-ink bg-paper">
            <div className="wrap flex h-14 items-center justify-between gap-4 sm:h-16">
                <a href="#top" className="t-label t-label-ink shrink-0 whitespace-nowrap hover:text-blue">
                    {SITE_CONFIG.name}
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
