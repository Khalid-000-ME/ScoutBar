import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import localFont from "next/font/local";
import { BRAND } from "@scout/shared";
import "./globals.css";
import { ParticleProvider } from "@/components/Particle";

/**
 * Three faces, each with a job.
 *
 * monogram (CC0, datagoblin) is the display and wordmark face. A pixel font is
 * the right register for a page whose texture is a field of characters: its
 * glyphs sit on the same grid the ASCII field is drawn on, so the type reads as
 * part of the texture rather than as a layer over it.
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
  src: "./fonts/monogram-extended.woff2",
  weight: "400",
  style: "normal",
  display: "swap",
  variable: "--font-hero",
  // monogram is drawn on a small pixel grid, so it renders a little short next
  // to Inter at the same size. The adjustments keep a pixel heading and the
  // body text beneath it on the same optical baseline.
  adjustFontFallback: false,
});

const body = Geist({
  subsets: ["latin"],
  display: "swap",
  variable: "--font-body",
  // Geist is a neo-grotesque with a tall x-height and very even colour, which
  // is what lets a heading sit at a normal weight and still carry - the old
  // treatment got its emphasis from being 200 and enormous, which looks
  // elegant in a screenshot and thin on a projector.
  weight: ["300", "400", "500", "600"],
});

// Mono is not only for numbers here. Secondary description text is set in it
// deliberately: it separates "what this is" from "what it says" without a
// second colour or a rule, and it is the texture the whole interface reads by.
const mono = Geist_Mono({
  subsets: ["latin"],
  display: "swap",
  variable: "--font-mono",
  weight: ["400", "500"],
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
  themeColor: "#0d1018",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${hero.variable} ${body.variable} ${mono.variable}`}>
      <body>
        <ParticleProvider>{children}</ParticleProvider>
      </body>
    </html>
  );
}
