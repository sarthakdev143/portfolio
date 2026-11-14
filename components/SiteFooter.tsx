import { SITE_CONFIG } from "@/lib/config";
import RegistrationMark from "@/components/print/RegistrationMark";

// The colophon. The privacy note is a placeholder that Task 14 finalises; the
// check-in's privacy line links here (#privacy).

const LINKS = [
    { label: "GitHub", href: SITE_CONFIG.socials.github, external: true },
    { label: "LinkedIn", href: SITE_CONFIG.socials.linkedin, external: true },
    { label: "Email", href: `mailto:${SITE_CONFIG.email}`, external: false },
    { label: "Resume (PDF)", href: SITE_CONFIG.resumePath, external: false, download: true },
];

export default function SiteFooter() {
    const year = new Date().getFullYear();
    return (
        <footer className="border-t-2 border-ink">
            <div className="wrap grid gap-12 py-14 lg:grid-cols-12 lg:gap-x-12 lg:py-20">
                <div className="lg:col-span-5">
                    <p className="t-title">{SITE_CONFIG.name}</p>
                    <p className="t-label mt-4">Full-stack &amp; AI engineer · {SITE_CONFIG.location}</p>
                    <a href={`mailto:${SITE_CONFIG.email}`} className="link-rule mt-6 inline-block text-[16px] font-semibold [overflow-wrap:anywhere]">
                        {SITE_CONFIG.email}
                    </a>
                </div>

                <nav aria-label="Elsewhere" className="lg:col-span-3">
                    <p className="t-label">Elsewhere</p>
                    <ul className="mt-4 flex flex-col gap-2.5">
                        {LINKS.map((l) => (
                            <li key={l.label}>
                                <a
                                    href={l.href}
                                    {...(l.external ? { target: "_blank", rel: "noopener noreferrer" } : {})}
                                    {...(l.download ? { download: true } : {})}
                                    className="link-rule text-[16px]"
                                >
                                    {l.label}
                                </a>
                            </li>
                        ))}
                    </ul>
                </nav>

                <section id="privacy" aria-labelledby="privacy-title" className="lg:col-span-4">
                    <h2 id="privacy-title" className="t-label">
                        Privacy
                    </h2>
                    <p className="mt-4 text-[15px] leading-relaxed text-ink-soft">
                        What I store from the check-in: the name, email, LinkedIn and answers you give, plus the
                        time, your country, the page that sent you and your browser, in a private Google Sheet I own.
                        Your name and role also stay in this browser so the site can greet you next time. It’s
                        never shared or sold. To have any of it deleted, email{" "}
                        <a href={`mailto:${SITE_CONFIG.email}`} className="link-rule [overflow-wrap:anywhere]">
                            {SITE_CONFIG.email}
                        </a>
                        .
                    </p>
                </section>
            </div>

            <div className="wrap">
                <div className="flex flex-col gap-3 border-t border-ink/25 py-6 sm:flex-row sm:items-center sm:justify-between">
                    <p className="t-label">
                        © {year} {SITE_CONFIG.name}
                    </p>
                    <p className="t-label flex items-center gap-3">
                        Set in Archivo, Instrument Serif &amp; JetBrains Mono
                        <RegistrationMark size={14} className="shrink-0 text-ink/60" />
                    </p>
                </div>
            </div>
        </footer>
    );
}
