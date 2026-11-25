import { SITE_CONFIG } from "@/lib/config";
import { PRIVACY } from "@/lib/copy";
import TerminalLink from "@/components/terminal/TerminalLink";

// The colophon: who, where, what the site keeps (PRIVACY in lib/copy.ts, said once),
// and the terminal's front door (the ` key is the back one).

export default function SiteFooter() {
    const year = new Date().getFullYear();
    return (
        <footer className="foot">
            <p className="kicker">
                © {year} {SITE_CONFIG.name} <span className="dim">· {SITE_CONFIG.location}</span>
            </p>
            <details id="privacy" className="foot-privacy">
                <summary className="kicker">Privacy</summary>
                <div className="foot-privacy-body body small">
                    <p>{PRIVACY.stored}</p>
                    <p>{PRIVACY.browser}</p>
                    <p>{PRIVACY.message}</p>
                    <p>{PRIVACY.analytics}</p>
                    <p>{PRIVACY.never}</p>
                    <p>
                        {PRIVACY.deletion} <a href={`mailto:${SITE_CONFIG.email}`}>{SITE_CONFIG.email}</a>.
                    </p>
                </div>
            </details>
            <TerminalLink />
            <p className="kicker dim">One fragment shader · no meshes · lake time is scroll</p>
        </footer>
    );
}
