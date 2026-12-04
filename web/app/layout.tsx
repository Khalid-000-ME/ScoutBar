import type { Metadata, Viewport } from "next";
import { Bricolage_Grotesque, JetBrains_Mono } from "next/font/google";
import localFont from "next/font/local";
import { BRAND } from "@pail/shared";
import "./globals.css";

/**
 * Three faces, each with a job.
 *
 * Geist Pixel is the hero only - a pixel display face reads as something
 * machine-made, which is the right note for a gate judged by an agent, and it is
 * deliberately not the serif that ends up on every project's hero.
 * Bricolage Grotesque does headings and body. JetBrains Mono does every number,
 * address and hash, with tabular figures so live values do not jitter as they
 * update.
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

const body = Bricolage_Grotesque({
  subsets: ["latin"],
  display: "swap",
  variable: "--font-body",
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
