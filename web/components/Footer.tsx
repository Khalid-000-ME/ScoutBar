import { BRAND } from "@pail/shared";

/**
 * The footer.
 *
 * The wordmark large and faded, a thin row of links that go somewhere real, and
 * nothing else. No sitemap of empty columns, no newsletter box, no invented
 * company address.
 */
export function Footer() {
  return (
    <footer style={{ borderTop: "1px solid var(--line)", paddingTop: "var(--s-7)", paddingBottom: "var(--s-5)" }}>
      <div className="shell">
        <div
          style={{
            display: "flex",
            flexWrap: "wrap",
            gap: "var(--s-5)",
            justifyContent: "space-between",
            alignItems: "baseline",
            marginBottom: "var(--s-7)",
          }}
        >
          <nav>
            <ul
              style={{
                listStyle: "none",
                margin: 0,
                padding: 0,
                display: "flex",
                gap: "var(--s-5)",
                flexWrap: "wrap",
                fontSize: "var(--t-sm)",
              }}
            >
              <li>
                <a href="/ledger" style={{ color: "var(--text-dim)" }}>
                  Ledger
                </a>
              </li>
              <li>
                <a href="/g/demo.pail.eth" style={{ color: "var(--text-dim)" }}>
                  Demo group
                </a>
              </li>
              <li>
                <a href={BRAND.repo} target="_blank" rel="noreferrer" style={{ color: "var(--text-dim)" }}>
                  GitHub
                </a>
              </li>
            </ul>
          </nav>

          <p className="mono" style={{ fontSize: "var(--t-xs)", color: "var(--text-faint)" }}>
            MIT licensed
          </p>
        </div>

        {/* The wordmark, large and faded. */}
        <div
          className="hero-face"
          aria-hidden="true"
          style={{
            fontSize: "clamp(4rem, 20vw, 14rem)",
            lineHeight: 0.85,
            color: "rgba(244, 244, 242, 0.055)",
            letterSpacing: "-0.03em",
            userSelect: "none",
          }}
        >
          {BRAND.name}
        </div>
      </div>
    </footer>
  );
}
