import { SITE_CONFIG } from "@/lib/config";
import { ENDING_COPY } from "@/lib/copy";
import ChapterTitle from "@/components/chapters/ChapterTitle";
import EndingHost from "./EndingHost";
import DmForm from "./DmForm";

// The shared ending: an invitation, and every way to answer it. The host sits with his
// laptop and says the closing line written for the visitor's role (ENDING_LINES); beside
// him, email and LinkedIn, and the resume in one tap; the message form takes the other
// column. Everything here is in the server HTML; only the host's line and the form wake up.

const linkedin = SITE_CONFIG.socials.linkedin;
const COPY = ENDING_COPY;

export default function Ending() {
    return (
        <section id="contact" data-scene="close" aria-labelledby="contact-title" className="ending">
            <div className="ending-sheet">
                <div className="wrap pt-[clamp(64px,7.5vw,112px)] pb-[clamp(56px,7vw,96px)]">
                    <div className="flex items-center gap-4">
                        <p className="t-label t-label-ink shrink-0">
                            Fin<span className="t-slash" aria-hidden="true">/</span>Your turn
                        </p>
                        <span aria-hidden="true" className="h-px flex-1 bg-ink/30" />
                    </div>

                    <div className="ending-body">
                        <ChapterTitle id="contact-title" className="t-mega">
                            {COPY.headline.lead} <em className="t-accent">{COPY.headline.accent}</em>
                        </ChapterTitle>

                        <div className="ending-scene">
                            <EndingHost />
                            <ul className="ending-list">
                                <li>
                                    <span className="t-label">{COPY.links.email}</span>
                                    <a href={`mailto:${SITE_CONFIG.email}`} className="link-rule ending-link">
                                        {SITE_CONFIG.email}
                                    </a>
                                </li>
                                <li>
                                    <span className="t-label">{COPY.links.linkedin}</span>
                                    <a href={linkedin} target="_blank" rel="noopener noreferrer" className="link-rule ending-link">
                                        {linkedin.replace(/^https?:\/\/(www\.)?linkedin\.com\//, "")}
                                        <span aria-hidden="true" className="ending-mark">
                                            ↗
                                        </span>
                                    </a>
                                </li>
                            </ul>
                            <a href={SITE_CONFIG.resumePath} download className="btn-paper ending-resume">
                                {COPY.links.resume} <span aria-hidden="true">↓</span>
                                <span className="sr-only"> ({COPY.links.resumeAction})</span>
                            </a>
                        </div>

                        <DmForm email={SITE_CONFIG.email} className="ending-form" />
                    </div>
                </div>
            </div>
            <div aria-hidden="true" className="ending-close-bay" />
        </section>
    );
}
