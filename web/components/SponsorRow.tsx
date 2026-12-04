"use client";

/**
 * "Built with", under the hero.
 *
 * Only technologies the project genuinely runs on, each linked to the section of
 * the page that documents how it is used rather than to a marketing site -
 * which is the thing that distinguishes a real integration from logo-dropping.
 *
 * The marks are the official ones, committed under public/brands and served
 * locally so nothing depends on a third-party CDN mid-demo. They are monochrome
 * variants, inheriting currentColor, so they sit at one visual weight.
 */

const BUILT_WITH = [
  { name: "Hedera", file: "hedera.svg", href: "#how", size: 20 },
  { name: "ENS", file: "ens.svg", href: "#how", size: 19 },
  { name: "Telegram", file: "telegram.svg", href: "#core", size: 20 },
  { name: "Ethereum", file: "ethereum.svg", href: "#proof", size: 17 },
  { name: "Anthropic", file: "anthropic.svg", href: "#core", size: 18 },
];

export function SponsorRow() {
  return (
    <div style={{ display: "grid", gap: "var(--s-3)" }}>
      <span className="mono" style={{ fontSize: "var(--t-xs)", color: "var(--text-faint)" }}>
        Built with
      </span>
      <ul
        style={{
          listStyle: "none",
          margin: 0,
          padding: 0,
          display: "flex",
          alignItems: "center",
          gap: "var(--s-6)",
          flexWrap: "wrap",
        }}
      >
        {BUILT_WITH.map((sponsor) => (
          <li key={sponsor.name}>
            <a href={sponsor.href} className="sponsor" title={sponsor.name} aria-label={sponsor.name}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={`/brands/${sponsor.file}`}
                alt={sponsor.name}
                // Normalised by optical weight rather than bounding box, so a
                // tall mark and a wide one read as the same size in the row.
                style={{ height: sponsor.size, width: "auto", display: "block" }}
              />
            </a>
          </li>
        ))}
      </ul>

      <style>{`
        .sponsor {
          display: block;
          /* One behaviour for every mark: dim at rest, full on hover. No spin,
             no bounce - the logos are not the product. */
          opacity: 0.45;
          filter: grayscale(1);
          transition: opacity 0.18s var(--ease), transform 0.18s var(--ease);
        }
        .sponsor:hover {
          opacity: 1;
          filter: none;
          transform: translateY(-2px);
        }
        .sponsor img {
          /* The marks are monochrome; tint them to the page's ink rather than
             recolouring the brand itself. */
          filter: invert(1);
        }
        @media (prefers-reduced-motion: reduce) {
          .sponsor { transition: none; }
          .sponsor:hover { transform: none; }
        }
      `}</style>
    </div>
  );
}
