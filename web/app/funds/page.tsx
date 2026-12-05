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

/** What the account refuses. One line each; the contract is the detail. */
const RULES: string[] = [
  "The agent cannot move money",
  "Every deal is approved by you",
  "No deal above its ceiling",
  "An unposted deal refunds itself",
  "Scout Bar takes 15%, at settlement only",
];

export default function Funds() {
  const total = FUNDS.availableMinor + FUNDS.escrowedMinor;
  const pct = (v: bigint) => (total > 0n ? Number((v * 1000n) / total) / 10 : 0);

  return (
    <Shell>
      <div className="bar">
        <span className="bar__title">Funds</span>
      </div>

      <div className="pane__body">
        <div className="pane__pad">
          <h1 className="pane__h">{formatAmount(FUNDS.availableMinor)} free to commit</h1>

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
              <span>What the account refuses</span>
            </div>
            <div className="pairs">
              {RULES.map((r) => (
                <div className="pair" key={r} style={{ gridTemplateColumns: "minmax(0,1fr)" }}>
                  <span className="pair__k">{r}</span>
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

        </div>
      </div>
    </Shell>
  );
}
