"use client";
// components/dive/ContactPanel.tsx
// The way to reach Sarthak, in plain view: the address with a copy button, and both
// forms right on the page. A message that's sent is sealed in a bottle and rises to the
// surface, and the page rises with it.
import { useState } from "react";
import { SITE_CONFIG } from "@/lib/config";
import { getLenis } from "@/lib/lenis";
import { oceanBus } from "@/components/ocean/bus";
import { track } from "@/lib/track";
import { Message, VisitorLog } from "@/components/home/Contact";

export default function ContactPanel() {
    const [tab, setTab] = useState<"message" | "log">("message");
    const [copied, setCopied] = useState(false);
    const copy = async () => {
        try {
            await navigator.clipboard.writeText(SITE_CONFIG.email);
            setCopied(true);
            track("email_copy");
            window.setTimeout(() => setCopied(false), 1800);
        } catch {
            window.location.href = `mailto:${SITE_CONFIG.email}`;
        }
    };
    const rise = () => {
        track("message_sent");
        oceanBus.emit({ type: "launch" });
        window.setTimeout(() => {
            const el = document.getElementById("ascent");
            const lenis = getLenis();
            if (el && lenis) lenis.scrollTo(el.getBoundingClientRect().top + window.scrollY + el.offsetHeight, { duration: 9 });
        }, 3200);
    };
    return (
        <div className="dv-contact">
            <div className="dv-mail">
                <a href={`mailto:${SITE_CONFIG.email}`} className="dv-mail-link">
                    {SITE_CONFIG.email}
                </a>
                <button type="button" className="dv-copy" onClick={copy} data-copied={copied || undefined}>
                    {copied ? "Copied" : "Copy"}
                </button>
            </div>
            <ul className="dv-socials">
                <li>
                    <a className="dv-social" href={SITE_CONFIG.socials.github} target="_blank" rel="noopener noreferrer">
                        GitHub <span aria-hidden="true">↗</span>
                    </a>
                </li>
                <li>
                    <a className="dv-social" href={SITE_CONFIG.socials.linkedin} target="_blank" rel="noopener noreferrer">
                        LinkedIn <span aria-hidden="true">↗</span>
                    </a>
                </li>
                <li>
                    <a className="dv-social dv-social-down" href={SITE_CONFIG.resumePath} onClick={() => track("resume_click", { from: "contact" })}>
                        Résumé <span aria-hidden="true">↓</span>
                    </a>
                </li>
            </ul>
            <div className="dv-forms">
                <div className="dv-tabs" role="tablist" aria-label="Ways to reach out">
                    <button type="button" role="tab" id="tab-msg" aria-selected={tab === "message"} aria-controls="panel-msg" onClick={() => setTab("message")}>
                        Write to me
                    </button>
                    <button type="button" role="tab" id="tab-log" aria-selected={tab === "log"} aria-controls="panel-log" onClick={() => setTab("log")}>
                        Sign the visitor log
                    </button>
                </div>
                <div id="panel-msg" role="tabpanel" aria-labelledby="tab-msg" hidden={tab !== "message"}>
                    <Message onSent={rise} />
                </div>
                <div id="panel-log" role="tabpanel" aria-labelledby="tab-log" hidden={tab !== "log"}>
                    <VisitorLog onSigned={() => track("visitor_log_signed")} />
                </div>
            </div>
        </div>
    );
}
