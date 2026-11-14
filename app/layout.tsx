// app/layout.tsx
import type { Metadata, Viewport } from "next";
import { Archivo, Instrument_Serif, JetBrains_Mono } from "next/font/google";
import Analytics from "@/components/Analytics";
import SmoothScroll from "@/components/SmoothScroll";
import Grain from "@/components/print/Grain";
import { LAZY_LAYOUT_ATTR } from "@/components/chapters/lazyLayout";
import "./globals.css";
import { cn } from "@/lib/utils";
import { SITE_CONFIG } from "@/lib/config";
import { serializeJsonLd, siteJsonLd } from "@/lib/seo";

// Display and body. The width axis lets headlines squeeze to ~62–70% while body copy
// stays at 100%, from one font file.
const archivo = Archivo({ subsets: ["latin"], axes: ["wdth"], variable: "--font-display" });
// Accent words only. `subsets` is needed for next/font to preload it.
const instrumentSerif = Instrument_Serif({
  weight: "400",
  style: ["normal", "italic"],
  subsets: ["latin"],
  variable: "--font-serif",
});
const jetbrainsMono = JetBrains_Mono({ subsets: ["latin"], variable: "--font-mono" });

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
  themeColor: "#f8ecdf",
  colorScheme: "light",
};

// Runs in <head>, before the page is parsed. A plain navigation that starts at the top
// of the page (no #anchor; not a reload or back/forward, which restore a scroll offset
// into the page) marks <html> data-lazy-layout, and globals.css then lays out the
// chapters below the cover only as they come near (content-visibility), so the first
// frame doesn't lay out the whole page. Anything else gets the whole page laid out at
// once, so a restored or anchored scroll lands where it should.
// The mark comes off again (components/chapters/lazyLayout) once anything could put an
// unseen chapter above the reader.
const LAZY_LAYOUT = `try{var n=performance.getEntriesByType("navigation")[0];if(!location.hash&&(!n||n.type==="navigate"))document.documentElement.setAttribute(${JSON.stringify(LAZY_LAYOUT_ATTR)},"")}catch(e){}`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    // suppressHydrationWarning: the script above may add data-lazy-layout before hydration.
    <html
      lang="en"
      className={cn(archivo.variable, instrumentSerif.variable, jetbrainsMono.variable)}
      suppressHydrationWarning
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: LAZY_LAYOUT }} />
      </head>
      <body className="antialiased">
        {/* Who this site is about, for search and answer engines (lib/seo). */}
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(siteJsonLd()) }} />
        <SmoothScroll>{children}</SmoothScroll>
        <Grain />
        {/* Google tag (gtag.js), on first interaction or a few idle seconds after load. */}
        <Analytics />
      </body>
    </html>
  );
}
