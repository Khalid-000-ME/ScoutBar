import { BRAND } from "@scout/shared";
import { Mark } from "@/components/Beacon";
import { proofs } from "@/lib/onchain";
import { FlowDemo } from "@/components/FlowDemo";

/**
 * The landing page, in the order the idea is understood:
 *
 *   the promise → the waste → the difference → how it works → the proof → start
 *
 * One point per section and nothing that has to be read twice.
 */

const STEPS = [
  ["01", "Brief", "What you sell, and what one signup is worth to you."],
  ["02", "Price", "The agent finds niche creators and fixes a ceiling per signup before any contact."],
  ["03", "Negotiate", "Forty at once, never above the ceiling. The contract refuses anything higher."],
  ["04", "Approve", "You approve a quote. The USDC moves into escrow, not to the creator."],
  ["05", "Release", "The post is verified, the escrow pays out. No post, automatic refund."],
];

export default function Home() {
  const proof = proofs().find((p) => !p.superseded && p.chainId === 296);
  const deal = proof?.deals[0];
  const shown = deal?.steps.filter((s) => ["quote", "approve", "escrow", "delivered", "settle"].includes(s.step)) ?? [];

  return (
    <div className="land">
      <header className="land__nav">
        <a href="/" className="land__brand">
          <Mark size={22} /> <span className="wordmark">Scout Bar</span>
        </a>
        <nav>
          <a href="/deck">Pitch deck</a>
          <a href="/chain">On chain</a>
          <a href="/funds">Funds</a>
          <a href="/runs">Runs</a>
          <a href={BRAND.repo} target="_blank" rel="noreferrer">GitHub</a>
          <a className="btn" href="/campaigns/new">Open the app</a>
        </nav>
      </header>

      <section className="land__hero">
        <h1>
          Brand promos priced in <em>cost-per-signup</em>.
        </h1>
        <p className="land__tag">The agent negotiates. You approve the payment in USDC.</p>
        <div className="land__cta">
          <a className="btn btn--lg" href="/campaigns/new">Start a campaign</a>
        </div>
        {/* Official logo files only, from /public/brands. Never redrawn. */}
        <div className="land__built">
          <span>Built on</span>
          <img src="/brands/hedera.svg" alt="Hedera" height={26} />
          <img src="/brands/ens.svg" alt="ENS" height={26} />
          <img src="/brands/bloxchain.png" alt="Bloxchain" height={44} style={{ margin: "-9px 0" }} />
        </div>
      </section>

      <section className="land__demo">
        <FlowDemo />
      </section>

      <section className="land__sec">
        <p className="land__eye">The problem</p>
        <h2>Promotion is bought by followers.</h2>
        <p className="land__lede">Customers come from fit, and nobody prices for it.</p>
        <div className="land__nums">
          <div><b>Followers</b><span>what a post is priced on</span></div>
          <div><b>Up front</b><span>when it is paid</span></div>
          <div className="is-bad"><b>Unknown</b><span>what one customer cost</span></div>
        </div>
      </section>

      <section className="land__sec">
        <p className="land__eye">The difference</p>
        <h2>Priced by what it brings you.</h2>
        <p className="land__lede">The ceiling is projected signups, times what one is worth to you, times the share you are willing to spend.</p>
        <div className="land__vs">
          <div className="land__card">
            <span className="land__k">A big general account</span>
            <span className="land__row">low reach · weak fit · few projected signups</span>
            <b className="is-bad">Low ceiling</b>
            <span className="land__k">whatever its rate card says</span>
          </div>
          <div className="land__card is-hot">
            <span className="land__k">A small niche account</span>
            <span className="land__row">high reach · strong fit · more projected signups</span>
            <b className="is-good">Higher ceiling</b>
            <span className="land__k">because it brings customers</span>
          </div>
        </div>
      </section>

      <section className="land__sec">
        <div className="land__rows">
          <div>
            <p className="land__eye">How it works</p>
            <h2>From a sentence to a settled deal.</h2>
            <p className="land__lede" style={{ marginTop: 0 }}>The agent does the finding and the haggling. Only you can release money.</p>
          </div>
          <ol className="land__list">
            {STEPS.map(([n, t, d]) => (
              <li key={n}>
                <span className="mono">{n}</span>
                <b>{t}</b>
                <p>{d}</p>
              </li>
            ))}
          </ol>
        </div>
        <p className="land__fee">Scout Bar earns a flat 15%, paid by the escrow on settlement. Nothing if nothing is delivered.</p>
      </section>

      {deal && proof?.explorer && (
        <section className="land__sec">
          <p className="land__eye">Proof</p>
          <h2>A real deal, settled in USDC on Hedera.</h2>
          <div className="land__chain">
            {shown.map((s) => (
              <a key={s.txHash} href={`${proof.explorer}/transaction/${s.txHash}`} target="_blank" rel="noreferrer">
                <b>{s.step}</b>
                <span>{s.what}</span>
                <span className="mono">{s.txHash.slice(0, 10)}…</span>
              </a>
            ))}
          </div>
        </section>
      )}

      <section className="land__end">
        <h2>Pay for customers, not followers.</h2>
        <a className="btn btn--lg" href="/campaigns/new">Start a campaign</a>
      </section>
    </div>
  );
}
