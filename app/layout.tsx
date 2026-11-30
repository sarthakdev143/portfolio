// app/layout.tsx
import type { Metadata, Viewport } from "next";
import { Archivo, Geist_Mono } from "next/font/google";
import Analytics from "@/components/Analytics";
import SmoothScroll from "@/components/SmoothScroll";
import "./globals.css";
import { cn } from "@/lib/utils";
import { SITE_CONFIG } from "@/lib/config";
import { serializeJsonLd, siteJsonLd } from "@/lib/seo";

// Display and body from one variable file: the width axis takes the standing words and
// titles down to 62% (extra-condensed) while body copy stays at 100%. Geist Mono sets the HUD.
// Not preloaded: every page now sets its words in its own faces (the .v2 pages' Instrument
// Sans and IBM Plex Mono), so these are only the body's fallback (the error page); preloaded,
// they were two font files on every page's critical path that nothing drew with. Still
// declared, so whatever does use them gets them on demand.
const archivo = Archivo({ subsets: ["latin"], axes: ["wdth"], variable: "--font-display", preload: false });
const geistMono = Geist_Mono({ subsets: ["latin"], variable: "--font-mono", preload: false });

export const metadata: Metadata = {
  // Required so relative OG/Twitter image URLs resolve to the real origin.
  // Without it Next falls back to http://localhost:3000 on non-Vercel builds.
  metadataBase: new URL(SITE_CONFIG.url),
  title: SITE_CONFIG.title,
  description: SITE_CONFIG.description,
  authors: [{ name: SITE_CONFIG.name, url: SITE_CONFIG.url }],
  creator: SITE_CONFIG.name,
  alternates: { canonical: "/" },
  // Search Console / Bing Webmaster ownership tags, from env vars set in Vercel (README).
  // Read at build time; unset, no tag is printed.
  verification: {
    google: process.env.GOOGLE_SITE_VERIFICATION || undefined,
    other: process.env.BING_SITE_VERIFICATION ? { "msvalidate.01": process.env.BING_SITE_VERIFICATION } : undefined,
  },
  // Let Google show the big preview image and a full-length snippet.
  robots: {
    index: true,
    follow: true,
    googleBot: { index: true, follow: true, "max-image-preview": "large", "max-snippet": -1, "max-video-preview": -1 },
  },
  openGraph: {
    title: SITE_CONFIG.title,
    description: SITE_CONFIG.description,
    url: "/",
    siteName: SITE_CONFIG.name,
    locale: "en_US",
    // Images come from app/opengraph-image.tsx via the file convention. A profile,
    // so link previews know this page is about a person.
    type: "profile",
    firstName: SITE_CONFIG.name.split(" ")[0],
    lastName: SITE_CONFIG.name.split(" ").slice(1).join(" "),
  },
  twitter: {
    card: "summary_large_image",
    title: SITE_CONFIG.title,
    description: SITE_CONFIG.description,
  },
};

export const viewport: Viewport = {
  themeColor: "#031019",
  colorScheme: "dark",
};


// Runs before the page paints. Where the lake can run (WebGL2), the words wait for it
// (data-lake="pending": they rise as each chapter arrives); without it, or without
// JavaScript, they're simply there. If the lake hasn't started within 8 s, stop waiting.
// Coming back to a page (Back/Forward) in a visit that has already seen the opening:
// skip it, so the page is simply there, where it was left.
const BACK = `try{var n=performance.getEntriesByType("navigation")[0];if(n&&n.type==="back_forward"&&sessionStorage.getItem("sp-intro")==="1")document.documentElement.setAttribute("data-back","")}catch(e){}`;
const LAKE_PENDING = `try{if(window.WebGL2RenderingContext){var d=document.documentElement;d.setAttribute("data-lake","pending");setTimeout(function(){if(d.getAttribute("data-lake")==="pending"){d.setAttribute("data-lake","late")}},8000)}}catch(e){}`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    // suppressHydrationWarning: the lake marks <html> (data-lake, data-ink) once it runs,
    // and browser extensions add their own attributes.
    <html lang="en" className={cn(archivo.variable, geistMono.variable)} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: LAKE_PENDING }} />
        <script dangerouslySetInnerHTML={{ __html: BACK }} />
      </head>
      <body>
        {/* Who this site is about, for search and answer engines (lib/seo). */}
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(siteJsonLd()) }} />
        <SmoothScroll>{children}</SmoothScroll>
        {/* Film grain at the screen's own resolution, over everything, under nothing. */}
        <div className="grain" aria-hidden="true" />
        {/* Google tag (gtag.js), on first interaction or a few idle seconds after load. */}
        <Analytics />
      </body>
    </html>
  );
}