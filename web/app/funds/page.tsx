import { formatAmount } from "@scout/shared";
import { Shell } from "@/components/Shell";
import { CAMPAIGNS, FUNDS, MOVEMENTS } from "@/lib/demo";

/**
 * Funds.
 *
 * Three balances rather than one, because they behave differently: escrowed
 * money is committed to a named post and comes back on its own if the post
 * never appears, and pending money has not moved at all. A single blended
 * "balance" would be the one figure on this screen capable of causing a
 * business to overcommit.
 *
 * The rules under them are what the account enforces, not what the agent
 * promises. They are the reason this page is short.
 */

const RULES: [string, string][] = [
  [
    "The agent cannot move money",
    "It quotes a deal and marks one delivered. Escrow is funded by the treasury and released by a permissionless settle. The agent key is in neither path.",
  ],
  [
    "Every deal is approved by you",
    "No threshold lets a commitment skip review, unless you set a per-deal cap yourself on a campaign.",
  ],
  [
    "No deal above its ceiling",
    "Stored with the quote, checked inside approve. A transaction for a cent more reverts, whoever signs it.",
  ],
  [
    "An unposted deal refunds itself",
    "Escrow expires on its own deadline. Anyone can call expire; the price and fee return to the treasury.",
  ],
  ["Scout takes 15%, once", "At settlement, capped as a constant in the contract. No retainer, no per-creator fee, no markup."],
];

export default function Funds() {
  const total = FUNDS.availableMinor + FUNDS.escrowedMinor;
  const pct = (v: bigint) => (total > 0n ? Number((v * 1000n) / total) / 10 : 0);

  return (
    <Shell>
      <div className="bar">
        <span className="bar__title">Funds</span>
        <span className="bar__sub">Your account, Scout added as an agent that can quote</span>
      </div>

      <div className="pane__body">
        <div className="pane__pad">
          <h1 className="pane__h">{formatAmount(FUNDS.availableMinor)} free to commit</h1>
          <p className="pane__lede">
            {formatAmount(FUNDS.escrowedMinor)} is held against posts that have not appeared yet.{" "}
            {formatAmount(FUNDS.pendingApprovalMinor)} is quoted and waiting on you &mdash; it has
            not moved and is not promised to anyone.
          </p>

          <div className="figs">
            {[
              ["Available", formatAmount(FUNDS.availableMinor), "Free to commit"],
              ["In escrow", formatAmount(FUNDS.escrowedMinor), "Held against a post"],
              ["Pending", formatAmount(FUNDS.pendingApprovalMinor), "Waiting on you"],
              ["Paid out", formatAmount(FUNDS.paidOutMinor), "All time, verified posts"],
              ["Commission", formatAmount(FUNDS.commissionPaidMinor), "15% of settlements"],
            ].map(([k, v, n]) => (
              <div className="fig" key={k}>
                <span className="fig__k">{k}</span>
                <span className="fig__v">{v}</span>
                <span className="fig__n">{n}</span>
              </div>
            ))}
          </div>

          <div className="card">
            <div className="card__h">
              <span>What the account will not do</span>
            </div>
            <div className="pairs">
              {RULES.map(([k, v]) => (
                <div className="pair" key={k}>
                  <span className="pair__k">{k}</span>
                  <span className="pair__v">{v}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="card">
            <div className="card__h">
              <span>Movements</span>
              <span>{formatAmount(total)} held</span>
            </div>
            <div className="card__b" style={{ paddingBottom: "var(--s-3)" }}>
              <div className="gauge" aria-hidden="true">
                <span className="gauge__part gauge__part--escrow" style={{ width: `${pct(FUNDS.escrowedMinor)}%` }} />
              </div>
              <div className="gauge-key">
                <span>
                  <i style={{ background: "var(--accent)" }} />
                  escrowed {formatAmount(FUNDS.escrowedMinor)}
                </span>
                <span>
                  <i style={{ background: "var(--ink-700)" }} />
                  free {formatAmount(FUNDS.availableMinor)}
                </span>
              </div>
            </div>

            <div className="pairs">
              {MOVEMENTS.map((m) => {
                const name = m.campaignId
                  ? (CAMPAIGNS.find((x) => x.id === m.campaignId)?.name ?? m.campaignId)
                  : "Treasury";
                return (
                  <div className="pair" key={`${m.at}-${m.what}`} style={{ gridTemplateColumns: "minmax(0,1fr) auto" }}>
                    <div style={{ minWidth: 0 }}>
                      <div className="pair__k">{m.what}</div>
                      <div className="mono" style={{ fontSize: "0.625rem", color: "var(--text-faint)", marginTop: 3 }}>
                        {m.at} · {name}
                      </div>
                    </div>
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
                  </div>
                );
              })}
            </div>
          </div>

          <p style={{ fontSize: "var(--t-xs)", color: "var(--text-faint)", lineHeight: 1.7, margin: 0, maxWidth: "62ch" }}>
            One row is the whole argument for escrow: on 27 Nov a deal expired unposted and $71.30
            came back without anyone noticing it was missing.
          </p>
        </div>
      </div>
    </Shell>
  );
}
