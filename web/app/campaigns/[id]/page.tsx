"use client";

import { use, useMemo, useState } from "react";
import { commissionMinor, costPerConversionMinor, formatAmount, toMinor } from "@scout/shared";
import { Nav } from "@/components/Nav";
import { Footer } from "@/components/Footer";
import { Chat } from "@/components/Chat";
import { campaign, FEE_BPS, type CreatorRow, type FundingMode } from "@/lib/demo";

/**
 * One campaign: the conversation on the left, what came out of it on the right.
 *
 * The two halves are the same object seen twice. The chat is where the brief
 * gets argued into shape and where the agent reports; the column beside it is
 * the state that conversation produced. Putting them on separate screens would
 * mean reading "forty negotiations closed, eleven over ceiling" and then
 * navigating somewhere else to see which eleven.
 */

const OUTCOME_LABEL: Record<CreatorRow["outcome"], string> = {
  agreed: "agreed",
  over_ceiling: "over ceiling",
  refused: "refused",
  no_reply: "no reply",
  open: "open",
};

const OUTCOME_TONE: Record<CreatorRow["outcome"], string> = {
  agreed: " tag--good",
  over_ceiling: " tag--bad",
  refused: " tag--bad",
  no_reply: "",
  open: " tag--live",
};

export default function CampaignPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const found = campaign(id);
  const isNew = id === "new";

  const [mode, setMode] = useState<FundingMode>(found?.fundingMode ?? "review_each");
  const [cap, setCap] = useState(() =>
    found ? (Number(found.autoCapMinor) / 1_000_000).toFixed(0) : "60",
  );
  const [approved, setApproved] = useState<Set<string>>(new Set());
  const [rejected, setRejected] = useState<Set<string>>(new Set());

  const quoted = useMemo(
    () => (found?.creators ?? []).filter((c) => c.priceMinor !== null),
    [found],
  );
  const others = useMemo(
    () => (found?.creators ?? []).filter((c) => c.priceMinor === null),
    [found],
  );

  const capMinor = useMemo(() => {
    const n = Number(cap);
    return Number.isFinite(n) && n > 0 ? toMinor(n.toFixed(2)) : 0n;
  }, [cap]);

  if (!isNew && !found) {
    return (
      <>
        <Nav />
        <main className="app">
          <section className="beat beat--loose">
            <div className="bleed">
              <h1 className="plate plate--lg">No campaign by that name.</h1>
              <p className="body" style={{ marginTop: "var(--s-4)" }}>
                <a className="link-underline" href="/campaigns">
                  Back to the list
                </a>
              </p>
            </div>
          </section>
        </main>
        <Footer />
      </>
    );
  }

  const decided = (hash: string) =>
    approved.has(hash) ? "approved" : rejected.has(hash) ? "rejected" : null;

  const approvedTotal = quoted
    .filter((c) => approved.has(c.hash))
    .reduce((s, c) => s + (c.priceMinor as bigint), 0n);
  const approvedConversions = quoted
    .filter((c) => approved.has(c.hash))
    .reduce((s, c) => s + c.conversions, 0);
  const cpa = costPerConversionMinor(approvedTotal, approvedConversions);

  const budget = found?.budgetMinor ?? 0n;
  const pending = quoted
    .filter((c) => decided(c.hash) === null)
    .reduce((s, c) => s + (c.priceMinor as bigint), 0n);
  const pct = (v: bigint) => (budget > 0n ? Number((v * 1000n) / budget) / 10 : 0);

  return (
    <>
      <Nav />
      <main className="app">
        <section className="beat beat--loose" id="top">
          <div className="bleed">
            <div className="console-head">
              <div>
                <p className="eyebrow" style={{ margin: "0 0 var(--s-3)" }}>
                  <a className="link-underline" href="/campaigns">
                    Campaigns
                  </a>{" "}
                  / {isNew ? "new" : id}
                </p>
                <h1 className="plate plate--lg" style={{ maxWidth: "22ch" }}>
                  {isNew ? "Tell it what you built." : found!.name}
                </h1>
                {!isNew && (
                  <p
                    className="mono"
                    style={{
                      fontSize: "var(--t-xs)",
                      color: "var(--text-faint)",
                      marginTop: "var(--s-3)",
                    }}
                  >
                    {found!.conversionDef} worth {formatAmount(found!.valuePerConversionMinor)}
                    {" · "}
                    keep {found!.targetMarginBps / 100}% {"· "}
                    budget {formatAmount(budget)} {"· "}
                    by {found!.deadline}
                  </p>
                )}
              </div>
              {!isNew && (
                <div className="console-head__actions">
                  <a className="btn btn--ghost" href="/slate">
                    Full slate
                  </a>
                  <a className="btn btn--ghost" href="/ledger">
                    Ledger
                  </a>
                </div>
              )}
            </div>

            <p className="demo-note">
              <b>WORKED EXAMPLE</b>
              <span>
                The conversation replies and the approvals toggle, but nothing leaves this browser.
                No files are uploaded, no model is called and no deal is committed.
              </span>
            </p>

            <div className="console-split">
              {/* ------------------------------------------------- the chat */}
              <Chat
                initial={found?.messages ?? []}
                placeholder={
                  isNew
                    ? "What do you sell, who should see it, and what is one customer worth?"
                    : "Change the brief, ask why a creator was declined, or tell it to stop."
                }
              />

              {/* ------------------------------------------------- the side */}
              <div style={{ display: "grid", gap: "var(--s-5)" }}>
                {/* How money gets committed. First, because it is the setting
                    that changes what every row below it means. */}
                <div className="panel">
                  <div className="panel__head">
                    <span>Funding</span>
                    <span className="tag">{mode === "review_each" ? "manual" : "automatic"}</span>
                  </div>

                  <div className="modes">
                    <button
                      type="button"
                      className={`mode${mode === "review_each" ? " mode--on" : ""}`}
                      onClick={() => setMode("review_each")}
                      aria-pressed={mode === "review_each"}
                    >
                      <span className="mode__dot" aria-hidden="true" />
                      <span>
                        <span className="mode__title">Review every deal</span>
                        <p className="mode__body">
                          Nothing is committed until you name it. The agent discovers, scores and
                          negotiates on its own, and then stops. This is what the governed Account
                          enforces by default, at any size.
                        </p>
                      </span>
                    </button>

                    <button
                      type="button"
                      className={`mode${mode === "auto_under_cap" ? " mode--on" : ""}`}
                      onClick={() => setMode("auto_under_cap")}
                      aria-pressed={mode === "auto_under_cap"}
                    >
                      <span className="mode__dot" aria-hidden="true" />
                      <span>
                        <span className="mode__title">Auto-fund under a cap</span>
                        <p className="mode__body">
                          A standing approval for any deal at or below the figure you set. Escrow
                          funds the moment the agent settles, and anything above the cap still
                          comes to you.
                        </p>
                        {mode === "auto_under_cap" && (
                          <span className="mode__cap" onClick={(e) => e.stopPropagation()}>
                            <label htmlFor="cap">cap per deal $</label>
                            <input
                              id="cap"
                              inputMode="decimal"
                              value={cap}
                              onChange={(e) => setCap(e.target.value.replace(/[^\d.]/g, ""))}
                            />
                          </span>
                        )}
                      </span>
                    </button>
                  </div>

                  {/*
                    The sentence this panel exists to make unmissable. Auto-funding
                    lowers the bar for a human looking at a deal; it does not and
                    cannot raise the ceiling, because the ceiling is checked inside
                    `PromoDeal.approve` and reverts there regardless of who sends
                    the transaction. A setting that implied otherwise would be the
                    product lying about its own central claim.
                  */}
                  <p className="panel__note">
                    Either way, the ceiling holds. It is computed from this brief&rsquo;s own
                    economics and checked inside the contract, so no setting on this page can
                    approve a deal above it &mdash; including this one, and including you.
                  </p>
                </div>

                {/* What you are deciding about. */}
                {!isNew && (
                  <>
                    <div className="panel">
                      <div className="panel__head">
                        <span>On the slate</span>
                        <span className="tag">{quoted.length}</span>
                      </div>

                      {quoted.map((c) => {
                        const price = c.priceMinor as bigint;
                        const rowCpa = costPerConversionMinor(price, c.conversions);
                        const state = decided(c.hash);
                        const auto = mode === "auto_under_cap" && price <= capMinor;
                        return (
                          <div className="who" key={c.hash}>
                            <div style={{ minWidth: 0 }}>
                              <a className="who__name link-underline" href={`/creators/${c.hash}`}>
                                {c.handle}
                                <span className="who__hash">{c.hash}</span>
                              </a>
                              <div className="who__meta">
                                {c.conversions} projected &middot;{" "}
                                {rowCpa === null ? "—" : formatAmount(rowCpa)} each &middot;{" "}
                                {c.confidence} confidence
                                {c.overlapsWith && (
                                  <span style={{ color: "var(--forfeit)" }}>
                                    {" "}
                                    &middot; overlaps {c.overlapsWith}
                                  </span>
                                )}
                              </div>
                            </div>

                            <div style={{ textAlign: "right" }}>
                              <div className="who__price">{formatAmount(price)}</div>
                              <div className="who__cpc">
                                ceiling {formatAmount(c.ceilingMinor)}
                              </div>
                            </div>

                            <div
                              style={{
                                gridColumn: "1 / -1",
                                display: "flex",
                                gap: "var(--s-2)",
                                alignItems: "center",
                                flexWrap: "wrap",
                              }}
                            >
                              {auto && state === null ? (
                                <span className="tag tag--live">
                                  auto-funds at settlement &mdash; under your ${cap} cap
                                </span>
                              ) : (
                                <>
                                  <button
                                    type="button"
                                    className={state === "approved" ? "btn" : "btn btn--ghost"}
                                    style={{ height: "var(--control-s)", fontSize: "var(--t-xs)" }}
                                    onClick={() => {
                                      setApproved((s) => new Set(s).add(c.hash));
                                      setRejected((s) => {
                                        const n = new Set(s);
                                        n.delete(c.hash);
                                        return n;
                                      });
                                    }}
                                  >
                                    {state === "approved" ? "Approved" : "Approve"}
                                  </button>
                                  <button
                                    type="button"
                                    className="btn btn--ghost"
                                    style={{
                                      height: "var(--control-s)",
                                      fontSize: "var(--t-xs)",
                                      color: state === "rejected" ? "var(--forfeit)" : undefined,
                                      borderColor:
                                        state === "rejected" ? "var(--forfeit)" : undefined,
                                    }}
                                    onClick={() => {
                                      setRejected((s) => new Set(s).add(c.hash));
                                      setApproved((s) => {
                                        const n = new Set(s);
                                        n.delete(c.hash);
                                        return n;
                                      });
                                    }}
                                  >
                                    {state === "rejected" ? "Rejected" : "Reject"}
                                  </button>
                                </>
                              )}
                            </div>
                          </div>
                        );
                      })}

                      <div className="panel__note">
                        <div className="gauge" aria-hidden="true">
                          <span
                            className="gauge__part gauge__part--settled"
                            style={{ width: `${pct(approvedTotal)}%` }}
                          />
                          <span
                            className="gauge__part gauge__part--pending"
                            style={{ width: `${pct(pending)}%` }}
                          />
                        </div>
                        <div className="gauge-key">
                          <span>
                            <i style={{ background: "var(--refund)" }} />
                            approved {formatAmount(approvedTotal)}
                          </span>
                          <span>
                            <i style={{ background: "var(--line-strong)" }} />
                            undecided {formatAmount(pending)}
                          </span>
                          <span>of {formatAmount(budget)}</span>
                        </div>
                        <p style={{ margin: "var(--s-3) 0 0" }}>
                          {approvedConversions > 0 ? (
                            <>
                              {approvedConversions} projected {found!.conversionDef.replace(/^an? /, "")}
                              s at {cpa === null ? "—" : formatAmount(cpa)} each. Commission{" "}
                              {formatAmount(commissionMinor(approvedTotal, FEE_BPS))} at 15%.
                            </>
                          ) : (
                            <>Approve a row and the projection, the cost per conversion and the commission appear here.</>
                          )}
                        </p>
                      </div>
                    </div>

                    {/* The ones that went nowhere. Not hidden behind a filter:
                        the ratio between this panel and the one above it is
                        most of what says whether the brief was priced right. */}
                    <div className="panel">
                      <div className="panel__head">
                        <span>Went nowhere</span>
                        <span className="tag">
                          {found!.notShown.over_ceiling +
                            found!.notShown.refused +
                            found!.notShown.no_reply}
                        </span>
                      </div>

                      {others.map((c) => (
                        <a className="who" key={c.hash} href={`/creators/${c.hash}`}>
                          <div style={{ minWidth: 0 }}>
                            <span className="who__name">
                              {c.handle}
                              <span className="who__hash">{c.hash}</span>
                            </span>
                            <div className="who__meta">
                              {c.turns} turn{c.turns === 1 ? "" : "s"} &middot; ceiling{" "}
                              {formatAmount(c.ceilingMinor)}
                              {c.rateCardMinor !== null &&
                                ` · held at ${formatAmount(c.rateCardMinor)}`}
                            </div>
                          </div>
                          <span className={`tag${OUTCOME_TONE[c.outcome]}`}>
                            {OUTCOME_LABEL[c.outcome]}
                          </span>
                        </a>
                      ))}

                      <div className="panel__note">
                        {found!.notShown.over_ceiling} held above their ceiling,{" "}
                        {found!.notShown.refused} refused and will never be approached again,{" "}
                        {found!.notShown.no_reply} never replied, and {found!.notShown.declined}{" "}
                        were declined before anyone was contacted.
                      </div>
                    </div>
                  </>
                )}
              </div>
            </div>
          </div>
        </section>
      </main>
      <Footer />
    </>
  );
}
