"use client";
// app/error.tsx
// When a page fails to render: the About page's water, one line, a way to try again and
// a way home. (Next 16: unstable_retry re-renders the segment.)
import Link from "next/link";
import "./home.css";
import "./about/about.css";

export default function Error({ unstable_retry }: { error: Error & { digest?: string }; unstable_retry: () => void }) {
    return (
        <div className="v2 v2-about">
            <main className="v2-about-main">
                <section aria-labelledby="err-title">
                    <p className="v2-mono v2-about-kicker">Something went wrong</p>
                    <h1 id="err-title" className="v2-about-title">
                        The water went dark.
                    </h1>
                    <p className="v2-about-lede">This page hit an error. Trying again usually brings it back.</p>
                    <p className="v2-about-links">
                        <button type="button" className="v2-mono v2-link" onClick={() => unstable_retry()}>
                            Try again
                        </button>
                        <Link href="/">Back to the dive →</Link>
                    </p>
                </section>
            </main>
        </div>
    );
}
