"use client";

import Script from "next/script";
import { useEffect, useState } from "react";

// Google Analytics, kept off the page's first seconds. gtag.js is a large script whose
// start-up runs as two long tasks; loaded with the page (even "lazyOnload") they land
// while a phone is still hydrating and drawing the opening. So it loads on the
// visitor's first interaction (a tap, a key, a wheel or a scroll), or once the page has
// sat idle for IDLE_AFTER_LOAD_MS after loading, whichever comes first. A visit that
// leaves within those first seconds without touching anything goes uncounted.

const GA_ID = "G-JH022B3HQH";

/** How long after the load event (if nobody has interacted) GA starts loading anyway. */
const IDLE_AFTER_LOAD_MS = 4000;

const FIRST_INPUT = ["pointerdown", "keydown", "wheel", "touchstart", "scroll"] as const;

export default function Analytics() {
    const [on, setOn] = useState(false);

    useEffect(() => {
        let timer = 0;
        let idle = 0;
        const start = () => setOn(true);
        for (const e of FIRST_INPUT) window.addEventListener(e, start, { once: true, passive: true });
        const afterLoad = () => {
            timer = window.setTimeout(() => {
                idle = window.requestIdleCallback ? window.requestIdleCallback(start, { timeout: 2000 }) : window.setTimeout(start, 0);
            }, IDLE_AFTER_LOAD_MS);
        };
        if (document.readyState === "complete") afterLoad();
        else window.addEventListener("load", afterLoad, { once: true });
        return () => {
            for (const e of FIRST_INPUT) window.removeEventListener(e, start);
            window.removeEventListener("load", afterLoad);
            window.clearTimeout(timer);
            if (idle && window.cancelIdleCallback) window.cancelIdleCallback(idle);
        };
    }, []);

    if (!on) return null;
    return (
        <>
            <Script src={`https://www.googletagmanager.com/gtag/js?id=${GA_ID}`} strategy="afterInteractive" />
            <Script id="google-analytics" strategy="afterInteractive">
                {`
                    window.dataLayer = window.dataLayer || [];
                    function gtag(){dataLayer.push(arguments);}
                    gtag('js', new Date());

                    gtag('config', '${GA_ID}');
                `}
            </Script>
        </>
    );
}
