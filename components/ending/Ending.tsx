import { SITE_CONFIG } from "@/lib/config";
import RegistrationMark from "@/components/print/RegistrationMark";
import MagneticButton from "@/components/print/MagneticButton";

// The shared ending: an invitation, and every way to answer it. Task 14 brings the
// host with his laptop, the per-role closing line and the inline DM form.

const github = SITE_CONFIG.socials.github;
const linkedin = SITE_CONFIG.socials.linkedin;

const SLIP = [
    { term: "Email", value: SITE_CONFIG.email, href: `mailto:${SITE_CONFIG.email}`, mark: "→" },
    { term: "LinkedIn", value: linkedin.replace(/^https?:\/\/(www\.)?linkedin\.com\//, ""), href: linkedin, mark: "↗" },
    { term: "GitHub", value: github.replace(/^https?:\/\/(www\.)?github\.com\//, ""), href: github, mark: "↗" },
    { term: "Resume", value: "Download the PDF", href: SITE_CONFIG.resumePath, mark: "↓" },
] as const;

export default function Ending() {
    return (
        <section id="contact" aria-labelledby="contact-title">
            <div className="wrap py-[clamp(80px,12vw,180px)]">
                <div className="flex items-center gap-4">
                    <p className="t-label t-label-ink shrink-0">
                        Fin<span className="t-slash" aria-hidden="true">/</span>Your turn
                    </p>
                    <span aria-hidden="true" className="h-px flex-1 bg-ink/30" />
                </div>

                <div className="mt-12 grid gap-16 lg:grid-cols-12 lg:gap-x-12">
                    <div className="lg:col-span-7">
                        <h2 id="contact-title" className="t-mega">
                            Let’s <em className="t-accent">talk.</em>
                        </h2>
                        <p className="t-lede mt-10">
                            If something here is close to what you’re building, or you just want to compare
                            notes, write to me.
                        </p>
                        <div className="mt-10 flex flex-wrap gap-4">
                            <MagneticButton href={`mailto:${SITE_CONFIG.email}`} className="btn-ink">
                                Write to me <span aria-hidden="true">→</span>
                            </MagneticButton>
                            <a href={SITE_CONFIG.resumePath} download className="btn-paper">
                                Resume <span aria-hidden="true">↓</span>
                            </a>
                        </div>
                    </div>

                    <div className="lg:col-span-5 lg:col-start-8 lg:self-end">
                        <div className="print-card print-card-lift p-6 sm:p-8">
                            <div className="flex items-center justify-between">
                                <p className="t-label t-label-ink">Contact slip</p>
                                <RegistrationMark size={16} className="text-ink/60" />
                            </div>
                            <dl className="mt-5">
                                {SLIP.map((row) => (
                                    <div
                                        key={row.term}
                                        className="grid items-baseline gap-x-4 gap-y-1 border-t border-ink/25 py-3.5 sm:grid-cols-[6.5rem_minmax(0,1fr)]"
                                    >
                                        <dt className="t-label">{row.term}</dt>
                                        <dd className="min-w-0 [overflow-wrap:anywhere]">
                                            <a
                                                href={row.href}
                                                {...(row.mark === "↗" ? { target: "_blank", rel: "noopener noreferrer" } : {})}
                                                {...(row.term === "Resume" ? { download: true } : {})}
                                                className="link-rule text-[16px] font-semibold"
                                            >
                                                {row.value}
                                            </a>
                                            <span aria-hidden="true" className="ml-2 font-mono text-[14px] text-orange">
                                                {row.mark}
                                            </span>
                                        </dd>
                                    </div>
                                ))}
                                <div className="grid grid-cols-[minmax(0,1fr)] gap-x-4 border-t border-ink/25 pt-3.5 sm:grid-cols-[6.5rem_minmax(0,1fr)]">
                                    <dt className="t-label">Based in</dt>
                                    <dd className="text-[16px] text-ink-soft">{SITE_CONFIG.location}</dd>
                                </div>
                            </dl>
                        </div>
                    </div>
                </div>
            </div>
        </section>
    );
}
