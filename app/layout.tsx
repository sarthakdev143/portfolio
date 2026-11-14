// app/layout.tsx
import type { Metadata, Viewport } from "next";
import { Archivo, Instrument_Serif, JetBrains_Mono } from "next/font/google";
import Script from "next/script";
import SmoothScroll from "@/components/SmoothScroll";
import Grain from "@/components/print/Grain";
import "./globals.css";
import { cn } from "@/lib/utils";
import { SITE_CONFIG } from "@/lib/config";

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
  alternates: { canonical: "/" },
  openGraph: {
    title: SITE_CONFIG.title,
    description: SITE_CONFIG.description,
    url: "/",
    siteName: SITE_CONFIG.name,
    // Images come from app/opengraph-image.tsx via the file convention.
    type: "website",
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

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={cn(archivo.variable, instrumentSerif.variable, jetbrainsMono.variable)}>
      <body className="antialiased">
        <SmoothScroll>{children}</SmoothScroll>
        <Grain />
        {/* Google tag (gtag.js) */}
        <Script
          src="https://www.googletagmanager.com/gtag/js?id=G-JH022B3HQH"
          strategy="afterInteractive"
        />
        <Script id="google-analytics" strategy="afterInteractive">
          {`
            window.dataLayer = window.dataLayer || [];
            function gtag(){dataLayer.push(arguments);}
            gtag('js', new Date());

            gtag('config', 'G-JH022B3HQH');
          `}
        </Script>
      </body>
    </html>
  );
}
