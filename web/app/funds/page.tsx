import { formatAmount } from "@scout/shared";
import { Nav } from "@/components/Nav";
import { Footer } from "@/components/Footer";
import { CAMPAIGNS, FUNDS, MOVEMENTS } from "@/lib/demo";

/**
 * Funds.
 *
 * The question this page answers is not "how much do I have" - a wallet
 * answers that. It is "what can this agent do with it", and the answer is a
 * list of things it cannot. So the balances are at the top, and the rules the
 * governed Account enforces are directly under them, before the history.
 *
 * `availableMinor` is deliberately the smallest-sounding of the balances. Money
 * in escrow is not available and money pending approval is not promised; a
 * single "balance" figure that blurred the three would be the one number on
 * this page capable of causing a business to overcommit.
 */

const KIND_SIGN: Record<string, string> = {
  deposit: "in",
  refund: "in",
  escrow: "held",
  settle: "out",
  commission: "out",
  fee: "out",
};

export default function Funds() {
  const committed = FUNDS.escrowedMinor + FUNDS.pendingApprovalMinor;
  const total = FUNDS.availableMinor + FUNDS.escrowedMinor;

  const pct = (v: bigint) => (total > 0n ? Number((v * 1000n) / total) / 10 : 0);

  const RULES: { rule: string; note: string }[] = [
    {
      rule: "The agent cannot move money.",
      note: "It can quote a deal and it can mark one delivered. Escrow is funded by the treasury and released by a permissionless settle after the post is verified. The agent key appears in neither path.",
    },
    {
      rule: "Every deal is approved by you.",
      note: "There is no threshold below which a commitment skips review, unless you set a per-deal cap yourself on that campaign - and that cap only lowers the bar for your attention, never the ceiling.",
    },
    {
      rule: "No deal above its ceiling, ever.",
      note: "The ceiling is stored with the quote and checked inside the approve call. A transaction for a cent more reverts, whoever signs it - you included.",
    },
    {
      rule: "A post that never appears refunds itself.",
      note: "Escrow expires on its own deadline. Anyone can call expire, and the price and the fee go back to the treasury. Nobody has to notice.",
    },
    {
      rule: "Scout is never paid from your balance twice.",
      note: "The commission is 15%, taken at settlement, capped as a constant in the contract. There is no retainer, no discovery fee per creator and no markup on the creator's price.",
    },
  ];

  return (
    <>
      <Nav />
      <main className="app">
        <section className="beat beat--loose" id="top">
          <div className="bleed">
            <p className="eyebrow--path">
              Treasury<span>/</span>funds
            </p>
            <h1 className="plate plate--xl" style={{ maxWidth: "24ch", marginBottom: "var(--s-5)" }}>
              {formatAmount(FUNDS.availableMinor)} free. {formatAmount(committed)} spoken for.
            </h1>
            <p className="body" style={{ maxWidth: "62ch", marginBottom: "var(--s-3)" }}>
              Three balances rather than one, because they behave differently. Money in escrow is
              committed to a specific post and comes back on its own if the post never appears.
              Money pending approval has not moved and is not promised to anyone &mdash; it is
              simply what the open slates would cost if you approved all of them.
            </p>
            <p className="mono" style={{ fontSize: "var(--t-xs)", color: "var(--text-faint)" }}>
              A worked example with fixed figures. No account is connected and nothing here is on
              chain.
            </p>

            <div className="stats" style={{ marginTop: "var(--s-7)" }}>
              {[
                {
                  label: "Available",
                  value: formatAmount(FUNDS.availableMinor),
                  note: "Free to commit to a deal",
                },
                {
                  label: "In escrow",
                  value: formatAmount(FUNDS.escrowedMinor),
                  note: "Approved, held against a specific post",
                },
                {
                  label: "Pending approval",
                  value: formatAmount(FUNDS.pendingApprovalMinor),
                  note: "Quoted and waiting on you. Not moved",
                },
                {
                  label: "Paid to creators",
                  value: formatAmount(FUNDS.paidOutMinor),
                  note: "All time, on verified posts only",
                },
                {
                  label: "Commission paid",
                  value: formatAmount(FUNDS.commissionPaidMinor),
                  note: "15% of settlements, all time",
                },
              ].map((item) => (
                <div key={item.label} className="stat">
                  <span className="stat__label">{item.label}</span>
                  <span className="stat__value">{item.value}</span>
                  <span className="stat__note">{item.note}</span>
                </div>
              ))}
            </div>

            <div className="panel" style={{ marginTop: "var(--s-6)" }}>
              <div className="panel__head">
                <span>Where the balance is</span>
                <span className="tag">{formatAmount(total)} held</span>
              </div>
              <div className="panel__note">
                <div className="gauge" aria-hidden="true">
                  <span className="gauge__part gauge__part--escrow" style={{ width: `${pct(FUNDS.escrowedMinor)}%` }} />
                  <span
                    className="gauge__part gauge__part--pending"
                    style={{ width: `${pct(FUNDS.pendingApprovalMinor)}%` }}
                  />
                </div>
                <div className="gauge-key">
                  <span>
                    <i style={{ background: "var(--accent)" }} />
                    escrowed {formatAmount(FUNDS.escrowedMinor)}
                  </span>
                  <span>
                    <i style={{ background: "var(--line-strong)" }} />
                    would-be, if you approved everything {formatAmount(FUNDS.pendingApprovalMinor)}
                  </span>
                  <span>of {formatAmount(total)}</span>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* ---------------------------------------------------------- the rules */}
        <section className="beat beat--loose" id="rules">
          <div className="bleed">
            <p className="eyebrow eyebrow--path">
              <span>[02]</span> What it cannot do
            </p>
            <h2 className="plate plate--lg" style={{ maxWidth: "26ch", marginBottom: "var(--s-5)" }}>
              Five rules, and none of them are settings.
            </h2>
            <p className="body" style={{ maxWidth: "60ch", marginBottom: "var(--s-6)" }}>
              These are enforced by the governed Account and the escrow contract, not by the
              agent&rsquo;s own good behaviour. An agent that chose to respect them would be a
              promise; this is a constraint.
            </p>

            <div className="rows">
              {RULES.map((r, i) => (
                <div className="row row--pair" key={r.rule}>
                  <span className="row__index">{String(i + 1).padStart(2, "0")}</span>
                  <div className="mono" style={{ fontSize: "var(--t-sm)", minWidth: 0 }}>
                    {r.rule}
                  </div>
                  <p style={{ fontSize: "var(--t-xs)", color: "var(--text-dim)", lineHeight: 1.6, margin: 0 }}>
                    {r.note}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* ------------------------------------------------------ the movements */}
        <section className="beat beat--loose" id="movements">
          <div className="bleed">
            <p className="eyebrow eyebrow--path">
              <span>[03]</span> Movements
            </p>
            <h2 className="plate" style={{ marginBottom: "var(--s-5)" }}>
              Every time the balance changed, and why.
            </h2>

            <div className="index index--ledger">
              {MOVEMENTS.map((m, i) => {
                const campaignName = m.campaignId
                  ? (CAMPAIGNS.find((c) => c.id === m.campaignId)?.name ?? m.campaignId)
                  : "Treasury";
                return (
                  <div
                    key={`${m.at}-${m.what}`}
                    className={`index__row${m.deltaMinor > 0n ? " index__row--live" : ""}`}
                  >
                    <span className="index__num">{String(i + 1).padStart(2, "0")}</span>

                    <div style={{ minWidth: 0 }}>
                      <div className="index__name">{m.what}</div>
                      <div
                        className="mono"
                        style={{ fontSize: "0.625rem", color: "var(--text-faint)", marginTop: 4 }}
                      >
                        {m.kind} &middot; {KIND_SIGN[m.kind]} &middot; {campaignName}
                      </div>
                    </div>

                    <span
                      className="mono"
                      style={{ fontSize: "var(--t-xs)", color: "var(--text-faint)", whiteSpace: "nowrap" }}
                    >
                      {m.at}
                    </span>

                    <span
                      className="mono"
                      style={{
                        fontSize: "var(--t-sm)",
                        whiteSpace: "nowrap",
                        color: m.deltaMinor > 0n ? "var(--refund)" : "var(--text-dim)",
                      }}
                    >
                      {m.deltaMinor > 0n ? "+" : "−"}
                      {formatAmount(m.deltaMinor < 0n ? -m.deltaMinor : m.deltaMinor)}
                    </span>

                    <span className="mono" style={{ fontSize: "var(--t-xs)", whiteSpace: "nowrap" }}>
                      {m.campaignId ? (
                        <a className="link-underline" href={`/campaigns/${m.campaignId}`}>
                          open
                        </a>
                      ) : (
                        <span style={{ color: "var(--text-faint)" }}>&mdash;</span>
                      )}
                    </span>
                  </div>
                );
              })}
            </div>

            <p
              className="mono"
              style={{
                fontSize: "var(--t-xs)",
                color: "var(--text-faint)",
                marginTop: "var(--s-6)",
                maxWidth: "70ch",
                lineHeight: 1.7,
              }}
            >
              One row here is the whole argument for escrow: on 27 Nov a deal expired unposted and
              $71.30 came back without anyone noticing it was missing. In the version of this
              business where the business pays a creator directly, that is a $71.30 loss and an
              email.
            </p>
          </div>
        </section>

        <section className="beat invert beat--close" id="deposit">
          <div className="bleed">
            <div className="close">
              <div className="close__lead">
                <p className="eyebrow eyebrow--path">
                  <span>[04]</span> Deposits
                </p>
                <h2 className="plate plate--lg">Your account, not ours.</h2>
              </div>
              <div className="close__side">
                <p className="close__note">
                  Funding is a transfer into an account the business controls, with Scout added as
                  an agent that can quote and nothing else. Withdrawing needs no permission from us
                  and cannot be blocked by us &mdash; the only money that will not move on request
                  is what is already escrowed against a live deal, and that releases or refunds on
                  its own deadline.
                </p>
                <div className="close__actions">
                  <a className="btn" href="/campaigns">
                    Campaigns
                  </a>
                  <a className="btn btn--ghost" href="/ledger">
                    Scout&rsquo;s own books
                  </a>
                </div>
              </div>
            </div>
          </div>
        </section>
      </main>
      <Footer />
    </>
  );
}
