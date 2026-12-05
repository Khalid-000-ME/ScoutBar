import { BRAND } from "@scout/shared";

/**
 * The footer.
 *
 * Three ruled cells of things that are actually true about this project, the
 * links, and then the wordmark run the full width of the page as the last thing
 * on it. No sitemap of empty columns, no newsletter box, no invented company
 * address.
 *
 * The wordmark is set to the viewport rather than to a type scale: it is the
 * one element on the site whose job is to be the end of the page, and a
 * full-bleed mark reads as an ending in a way a large-but-contained one does
 * not. It is `aria-hidden` because it is the site's name repeated for the third
 * time in the document, and the first two are in the nav and the title.
 */
export function Footer() {
  return (
    <footer className="foot">
      <div className="bleed">
        <div className="cells cells--3 foot__facts">
          <div className="foot__fact">
            <span className="foot__label mono">Source</span>
            <a className="foot__value" href={BRAND.repo} target="_blank" rel="noreferrer">
              github.com/Khalid-000-ME/pail
            </a>
            <span className="foot__note">The escrow, the agent, the server and this page.</span>
          </div>

          <div className="foot__fact">
            <span className="foot__label mono">Licence</span>
            <span className="foot__value">MIT</span>
            <span className="foot__note">Use it, fork it, run your own campaigns.</span>
          </div>

          <div className="foot__fact">
            <span className="foot__label mono">Assessments</span>
            <a className="foot__value" href="/ledger">
              Published, all of them
            </a>
            <span className="foot__note">
              Declines included, and there are far more of those.
            </span>
          </div>
        </div>

        <nav className="foot__nav" aria-label="Footer">
          <a href="/pitch">The pitch</a>
          <a href="/campaigns">Campaigns</a>
          <a href="/funds">Funds</a>
          <a href="/slate">A slate</a>
          <a href="/ledger">Ledger</a>
          <a href={BRAND.repo} target="_blank" rel="noreferrer">
            GitHub
          </a>
        </nav>
      </div>

      {/* The wordmark, set to the page rather than to the type scale. */}
      <div className="foot__mark hero-face" aria-hidden="true">
        {BRAND.name}
      </div>
    </footer>
  );
}
