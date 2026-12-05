"use client";

import { use, useMemo, useState } from "react";
import { costPerConversionMinor, formatAmount, toMinor } from "@scout/shared";
import { Shell } from "@/components/Shell";
import { Chat } from "@/components/Chat";
import { campaign, type CreatorRow, type FundingMode } from "@/lib/demo";

/**
 * One campaign: the conversation, and what it produced.
 *
 * The chat is the page. The rail beside it is the state that conversation
 * created - the creators it found and the prices it got - because reading
 * "forty negotiations closed, five under ceiling" and then having to navigate
 * somewhere else to see which five is the one thing this screen must not do.
 *
 * Everything else that used to be here - the brief's economics, the counts of
 * what went nowhere, the explanation of the funding modes - is one line each
 * or gone. A campaign screen is for deciding, not for reading about deciding.
 */

const OUTCOME: Record<CreatorRow["outcome"], [string, string]> = {
  agreed: ["agreed", " tag--good"],
  over_ceiling: ["over ceiling", " tag--bad"],
  refused: ["refused", " tag--bad"],
  no_reply: ["no reply", ""],
  open: ["open", " tag--live"],
};

export default function CampaignPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const isNew = id === "new";
  const c = campaign(id);

  const [mode, setMode] = useState<FundingMode>(c?.fundingMode ?? "review_each");
  const [cap, setCap] = useState(() => (c ? String(Number(c.autoCapMinor) / 1_000_000) : "60"));
  const [decided, setDecided] = useState<Record<string, "yes" | "no">>({});

  const quoted = useMemo(() => (c?.creators ?? []).filter((x) => x.priceMinor !== null), [c]);
  const rest = useMemo(() => (c?.creators ?? []).filter((x) => x.priceMinor === null), [c]);

  const capMinor = useMemo(() => {
    const n = Number(cap);
    return Number.isFinite(n) && n > 0 ? toMinor(n.toFixed(2)) : 0n;
  }, [cap]);

  if (!isNew && !c) {
    return (
      <Shell>
        <div className="bar">
          <span className="bar__title">Not found</span>
        </div>
        <div className="pane__body">
          <div className="pane__pad">
            <h1 className="pane__h">No campaign by that name.</h1>
            <p className="pane__lede">
              <a className="link-underline" href="/campaigns">
                Back to the list
              </a>
            </p>
          </div>
        </div>
      </Shell>
    );
  }

  const approvedTotal = quoted
    .filter((x) => decided[x.hash] === "yes")
    .reduce((s, x) => s + (x.priceMinor as bigint), 0n);
  const approvedConv = quoted
    .filter((x) => decided[x.hash] === "yes")
    .reduce((s, x) => s + x.conversions, 0);
  const cpa = costPerConversionMinor(approvedTotal, approvedConv);
  const undecided = quoted
    .filter((x) => !decided[x.hash])
    .reduce((s, x) => s + (x.priceMinor as bigint), 0n);
  const budget = c?.budgetMinor ?? 0n;
  const pct = (v: bigint) => (budget > 0n ? Number((v * 1000n) / budget) / 10 : 0);

  const chat = (
    <Chat
      initial={c?.messages ?? []}
      placeholder={
        isNew
          ? "What do you sell, who should see it, and what is one customer worth?"
          : "Reply, change the brief, or ask why someone was declined"
      }
      greeting={
        isNew
          ? {
              title: "What should the agent buy?",
              sub: "Describe the product and what a customer is worth. Attach a brand guide if you have one.",
            }
          : undefined
      }
      seeds={
        isNew
          ? ["Promote a devtool to backend engineers", "A signup is worth $8 to us", "Budget $1,500 by the 20th"]
          : []
      }
    />
  );

  if (isNew) {
    return (
      <Shell>
        <div className="bar">
          <span className="bar__title">New campaign</span>
        </div>
        {chat}
      </Shell>
    );
  }

  return (
    <Shell>
      <div className="bar">
        <span className="bar__title">{c!.name}</span>
        <span className="bar__sub">
          {c!.conversionDef} · {formatAmount(c!.valuePerConversionMinor)} each · budget{" "}
          {formatAmount(budget)}
        </span>
        <div className="bar__actions">
          <a className="side__link" href="/funds" style={{ fontSize: "var(--t-xs)" }}>
            Funds
          </a>
        </div>
      </div>

      <div className="with-rail">
        {chat}

        <aside className="rail-col">
          {/* Money. One control, one sentence, no cards of prose. */}
          <div className="rail__head">
            <span>Funding</span>
            <span className="tag">{mode === "review_each" ? "manual" : `auto ≤ $${cap}`}</span>
          </div>

          <div className="seg">
            <button type="button" aria-pressed={mode === "review_each"} onClick={() => setMode("review_each")}>
              Review each
            </button>
            <button
              type="button"
              aria-pressed={mode === "auto_under_cap"}
              onClick={() => setMode("auto_under_cap")}
            >
              Auto under cap
            </button>
          </div>

          {mode === "auto_under_cap" && (
            <div className="cap-row">
              <label htmlFor="cap">cap per deal $</label>
              <input
                id="cap"
                inputMode="decimal"
                value={cap}
                onChange={(e) => setCap(e.target.value.replace(/[^\d.]/g, ""))}
              />
            </div>
          )}

          {/*
            The one sentence this control must carry. Auto-funding lowers the
            bar for your attention; it cannot raise the ceiling, because the
            ceiling is checked inside `PromoDeal.approve` and reverts whoever
            signs. A setting that implied otherwise would have the product
            lying about its own central claim.
          */}
          <p className="rail__note">
            Neither setting can approve a deal above its ceiling &mdash; that is checked in the
            contract, not here.
          </p>

          <div className="rail__head">
            <span>Slate</span>
            <span className="tag">
              {formatAmount(approvedTotal)} of {formatAmount(budget)}
            </span>
          </div>

          {quoted.map((x) => {
            const price = x.priceMinor as bigint;
            const auto = mode === "auto_under_cap" && price <= capMinor;
            const state = decided[x.hash];
            return (
              <div className="who" key={x.hash}>
                <div style={{ minWidth: 0 }}>
                  <a className="who__name link-underline" href={`/creators/${x.hash}`}>
                    {x.handle}
                  </a>
                  <div className="who__meta">
                    {x.conversions} projected ·{" "}
                    {costPerConversionMinor(price, x.conversions) === null
                      ? "—"
                      : formatAmount(costPerConversionMinor(price, x.conversions) as bigint)}{" "}
                    each
                  </div>
                </div>
                <div>
                  <div className="who__price">{formatAmount(price)}</div>
                  <div className="who__cpc">ceiling {formatAmount(x.ceilingMinor)}</div>
                </div>

                <div className="who__act">
                  {auto && !state ? (
                    <span className="tag tag--live">auto-funds at settlement</span>
                  ) : (
                    <>
                      <button
                        type="button"
                        data-on={state === "yes" ? "yes" : undefined}
                        onClick={() => setDecided((d) => ({ ...d, [x.hash]: "yes" }))}
                      >
                        {state === "yes" ? "Approved" : "Approve"}
                      </button>
                      <button
                        type="button"
                        data-on={state === "no" ? "no" : undefined}
                        onClick={() => setDecided((d) => ({ ...d, [x.hash]: "no" }))}
                      >
                        {state === "no" ? "Rejected" : "Reject"}
                      </button>
                    </>
                  )}
                </div>
              </div>
            );
          })}

          <div className="rail__note">
            <div className="gauge" aria-hidden="true">
              <span className="gauge__part gauge__part--settled" style={{ width: `${pct(approvedTotal)}%` }} />
              <span className="gauge__part gauge__part--pending" style={{ width: `${pct(undecided)}%` }} />
            </div>
            <div className="gauge-key">
              <span>
                <i style={{ background: "var(--refund)" }} />
                approved {formatAmount(approvedTotal)}
              </span>
              <span>
                <i style={{ background: "var(--line-strong)" }} />
                undecided {formatAmount(undecided)}
              </span>
            </div>
            {approvedConv > 0 && (
              <p style={{ margin: "var(--s-3) 0 0" }}>
                {approvedConv} projected at {cpa === null ? "—" : formatAmount(cpa)} each.
              </p>
            )}
          </div>

          {rest.length > 0 && (
            <>
              <div className="rail__head">
                <span>Went nowhere</span>
                <span className="tag">
                  {c!.notShown.over_ceiling + c!.notShown.refused + c!.notShown.no_reply}
                </span>
              </div>
              {rest.map((x) => (
                <a className="who" key={x.hash} href={`/creators/${x.hash}`}>
                  <div style={{ minWidth: 0 }}>
                    <span className="who__name">{x.handle}</span>
                    <div className="who__meta">ceiling {formatAmount(x.ceilingMinor)}</div>
                  </div>
                  <span className={`tag${OUTCOME[x.outcome][1]}`}>{OUTCOME[x.outcome][0]}</span>
                </a>
              ))}
              <p className="rail__note">
                {c!.notShown.declined} more were declined before anyone was contacted.
              </p>
            </>
          )}
        </aside>
      </div>
    </Shell>
  );
}
