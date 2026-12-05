import { formatAmount } from "@scout/shared";
import { Nav } from "@/components/Nav";
import { Footer } from "@/components/Footer";
import { CAMPAIGNS, type Campaign } from "@/lib/demo";

/**
 * Every campaign, with the one number that says whether it worked.
 *
 * Ordered newest first and not sortable, deliberately. A list of four things
 * does not need a sort control, and the column somebody would reach for -
 * cost per conversion - is not comparable across campaigns that define a
 * conversion differently. A signup and a paid workspace in the same sorted
 * column would be a lie told by a table header.
 */

const STATE_LABEL: Record<Campaign["state"], string> = {
  drafting: "drafting",
  discovering: "discovering",
  negotiating: "negotiating",
  awaiting_approval: "waiting on you",
  running: "running",
  closed: "closed",
};

const STATE_TONE: Record<Campaign["state"], string> = {
  drafting: "",
  discovering: " tag--live",
  negotiating: " tag--live",
  awaiting_approval: " tag--live",
  running: " tag--good",
  closed: "",
};

function settled(c: Campaign) {
  const quoted = c.creators.filter((x) => x.priceMinor !== null);
  const total = quoted.reduce((s, x) => s + (x.priceMinor as bigint), 0n);
  const conversions = quoted.reduce((s, x) => s + x.conversions, 0);
  return { count: quoted.length, total, conversions };
}

const WORDS = ["No", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine"];

/** Small counts read better as words, and this one is always small. */
function count(n: number): string {
  return WORDS[n] ?? String(n);
}

export default function Campaigns() {
  const waiting = CAMPAIGNS.filter((c) => c.state === "awaiting_approval").length;

  return (
    <>
      <Nav />
      <main className="app">
        <section className="beat beat--loose" id="top">
          <div className="bleed">
            <div className="console-head">
              <div>
                <p className="eyebrow" style={{ margin: "0 0 var(--s-3)" }}>
                  Campaigns
                </p>
                <h1 className="plate plate--lg" style={{ maxWidth: "20ch" }}>
                  {count(CAMPAIGNS.length)} briefs.{" "}
                  {waiting === 0 ? "None waiting on you." : `${count(waiting)} waiting on you.`}
                </h1>
              </div>
              <div className="console-head__actions">
                <a className="btn" href="/campaigns/new">
                  New campaign
                </a>
                <a className="btn btn--ghost" href="/funds">
                  Funds
                </a>
              </div>
            </div>

            <p className="demo-note">
              <b>WORKED EXAMPLE</b>
              <span>
                Fixed figures, held in the browser. Nothing here is a live campaign and no money
                has moved.
              </span>
            </p>

            <div className="rows">
              {CAMPAIGNS.map((c, index) => {
                const s = settled(c);
                const cpa = s.conversions > 0 ? s.total / BigInt(s.conversions) : null;
                return (
                  <a className="row row--slate" key={c.id} href={`/campaigns/${c.id}`}>
                    <span className="row__index">{String(index + 1).padStart(2, "0")}</span>

                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontSize: "var(--t-md)", fontWeight: 500 }}>{c.name}</div>
                      <div className={`tag${STATE_TONE[c.state]}`} style={{ marginTop: 5 }}>
                        {STATE_LABEL[c.state]}
                      </div>
                    </div>

                    <div>
                      <div className="mono" style={{ fontSize: "var(--t-sm)" }}>
                        {formatAmount(s.total)}
                      </div>
                      <div
                        className="mono"
                        style={{ fontSize: "0.625rem", color: "var(--text-faint)", marginTop: 4 }}
                      >
                        of {formatAmount(c.budgetMinor)} budget
                      </div>
                    </div>

                    <div>
                      <div className="display" style={{ fontSize: "var(--t-lg)", lineHeight: 1.1 }}>
                        {cpa === null ? "—" : formatAmount(cpa)}
                      </div>
                      <div
                        className="mono"
                        style={{ fontSize: "0.625rem", color: "var(--text-faint)", marginTop: 4 }}
                      >
                        per {c.conversionDef.replace(/^an? /, "")}
                        {s.conversions > 0 && ` · ${s.conversions} projected`}
                      </div>
                    </div>

                    <div style={{ minWidth: 0 }}>
                      <p
                        style={{
                          fontSize: "var(--t-xs)",
                          color: "var(--text-dim)",
                          lineHeight: 1.55,
                          margin: 0,
                        }}
                      >
                        {c.product}
                      </p>
                      <p
                        className="mono"
                        style={{
                          fontSize: "0.625rem",
                          color: "var(--text-faint)",
                          margin: "6px 0 0",
                        }}
                      >
                        {s.count} on the slate &middot; {c.notShown.over_ceiling} over ceiling
                        &middot; {c.notShown.refused} refused &middot; {c.notShown.declined} declined
                      </p>
                    </div>
                  </a>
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
              The declined and walked-away counts are on every row on purpose. A campaign list that
              showed only what was bought would be a survivor list, and the ratio between those two
              columns is most of what tells you whether a brief was priced right.
            </p>
          </div>
        </section>
      </main>
      <Footer />
    </>
  );
}
