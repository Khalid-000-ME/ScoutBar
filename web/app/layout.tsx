import type { Metadata, Viewport } from "next";
import { Inter, JetBrains_Mono } from "next/font/google";
import localFont from "next/font/local";
import { BRAND } from "@pail/shared";
import "./globals.css";

/**
 * Three faces, each with a job.
 *
 * Geist Pixel is the wordmark only - a pixel display face reads as something
 * machine-made, which is the right note for a gate judged by an agent, and it
 * ties the mark to the ASCII field behind it.
 *
 * Inter does everything else, headings included. Headings take it at weight 200
 * with tracking pulled to -0.035em and leading to 0.92: large, thin and tight,
 * so the size carries the emphasis instead of the weight. One variable family
 * across display and UI means headings and body are the same voice at different
 * weights rather than two families negotiating.
 *
 * JetBrains Mono does every number, address and hash, with tabular figures so
 * live values do not jitter as they update.
 *
 * All three are self-hosted through next/font, so there is no flash and no
 * silent fallback to a system face. Geist Pixel goes through next/font/local
 * from a committed file: it is newer than Next's bundled Google Fonts index, and
 * a screen-recorded demo should not depend on a CDN request completing.
 */

const hero = localFont({
  src: "./fonts/GeistPixel-Regular.ttf",
  weight: "400",
  style: "normal",
  display: "swap",
  variable: "--font-hero",
});

const body = Inter({
  subsets: ["latin"],
  display: "swap",
  variable: "--font-body",
  // The display treatment needs 200; the UI needs 400-600. One variable face
  // covers both, so headings and body are the same voice at different weights
  // rather than two families negotiating.
  weight: ["200", "300", "400", "500", "600"],
});

const mono = JetBrains_Mono({
  subsets: ["latin"],
  display: "swap",
  variable: "--font-mono",
});

export const metadata: Metadata = {
  title: `${BRAND.name} - ${BRAND.tagline}`,
  description: BRAND.what,
  applicationName: BRAND.name,
  icons: {
    icon: [{ url: "/favicon.svg", type: "image/svg+xml" }],
    apple: "/favicon.svg",
  },
  openGraph: {
    title: BRAND.name,
    description: BRAND.tagline,
    siteName: BRAND.name,
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: BRAND.name,
    description: BRAND.tagline,
  },
};

export const viewport: Viewport = {
  themeColor: "#14171c",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${hero.variable} ${body.variable} ${mono.variable}`}>
      <body>{children}</body>
    </html>
  );
}
