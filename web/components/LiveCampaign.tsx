"use client";

import { useCallback, useEffect, useState } from "react";
import { Chat } from "@/components/Chat";
import { SlateDeal } from "@/components/SlateDeal";
import { ceilingPer } from "@/lib/brief";
import { CHATS_EVENT } from "@/lib/chats";
import { liveData, type LiveData } from "@/lib/liveCampaign";

/**
 * A campaign started in the chat, with the same tabs as the example campaigns:
 * Chat, Dashboard, Quotes, Posts and Brief - every figure from this campaign's
 * own runs and transactions. The chat stays mounted behind the other tabs, so
 * a run in progress keeps streaming while you look at the numbers.
 */

type Tab = "chat" | "dashboard" | "quotes" | "posts" | "brief";
const TABS: [Tab, string][] = [
  ["chat", "Chat"],
  ["dashboard", "Dashboard"],
  ["quotes", "Quotes"],
  ["posts", "Posts"],
  ["brief", "Brief"],
];

const usd = (minor: number | string) => `$${(Number(minor) / 1e6).toFixed(2)}`;
const hash = (h: string) => `https://hashscan.io/testnet/transaction/${h}`;

export function LiveCampaign(props: React.ComponentProps<typeof Chat>) {
  const [chatId, setChatId] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>("chat");
  const [data, setData] = useState<LiveData | null>(null);
  const [bal, setBal] = useState<number | null>(null);

  const load = useCallback(() => {
    const sp = new URLSearchParams(window.location.search);
    const id = sp.get("chat");
    setChatId(id);
    setData(id ? liveData(id) : null);
  }, []);

  useEffect(() => {
    const t = new URLSearchParams(window.location.search).get("tab") as Tab | null;
    if (t && TABS.some(([k]) => k === t)) setTab(t);
    load();
    window.addEventListener(CHATS_EVENT, load);
    window.addEventListener("storage", load);
    const poll = setInterval(load, 3000);
    return () => {
      window.removeEventListener(CHATS_EVENT, load);
      window.removeEventListener("storage", load);
      clearInterval(poll);
    };
  }, [load]);

  const loadBal = useCallback(() => {
    void fetch("/api/wallet")
      .then((r) => r.json() as Promise<{ usdcMinor?: string }>)
      .then((w) => setBal(w.usdcMinor ? Number(w.usdcMinor) : null))
      .catch(() => setBal(null));
  }, []);
  useEffect(loadBal, [loadBal]);

  const go = (t: Tab) => {
    setTab(t);
    const sp = new URLSearchParams(window.location.search);
    if (t === "chat") sp.delete("tab");
    else sp.set("tab", t);
    window.history.replaceState(null, "", `${window.location.pathname}?${sp.toString()}`);
    load();
  };

  const counts = { quotes: data?.deals.length ?? 0, posts: data?.deals.filter((d) => d.delivery).length ?? 0 };

  return (
    <div style={{ display: "flex", flexDirection: "column", minHeight: 0, flex: 1 }}>
      {chatId && (
        <nav className="tabs" aria-label="Campaign">
          {TABS.map(([k, label]) => (
            <button
              key={k}
              type="button"
              className={`tab${tab === k ? " tab--on" : ""}`}
              onClick={() => go(k)}
              aria-current={tab === k ? "page" : undefined}
              style={{ background: "none", border: 0, cursor: "pointer", font: "inherit" }}
            >
              {label}
              {k === "quotes" && counts.quotes > 0 && <span className="tab__n">{counts.quotes}</span>}
              {k === "posts" && counts.posts > 0 && <span className="tab__n">{counts.posts}</span>}
            </button>
          ))}
        </nav>
      )}

      <div style={{ display: tab === "chat" ? "flex" : "none", flexDirection: "column", minHeight: 0, flex: 1 }}>
        <Chat {...props} />
      </div>

      {tab !== "chat" && (
        <div className="pane__body">
          <div className="pane__pad live">
            {!data && <p className="live__empty">Nothing yet. Describe the campaign in the chat and run the agents.</p>}
            {data && tab === "dashboard" && <Dashboard d={data} />}
            {data && tab === "quotes" && (
              <>
                <div className="live__head">
                  <h2>Quotes</h2>
                  <span className="mono">{bal === null ? "" : `wallet ${(bal / 1e6).toFixed(2)} USDC · Hedera testnet`}</span>
                </div>
                {data.deals.length === 0 ? (
                  <p className="live__empty">No quotes yet. A run's slate appears here.</p>
                ) : (
                  <ul className="slate__list live__slate">
                    {data.deals.map((d) => (
                      <SlateDeal
                        key={`${d.brief}:${d.handle}`}
                        row={{ handle: d.handle, priceMinor: d.priceMinor, ceilingMinor: d.ceilingMinor, signups: d.signups }}
                        brief={d.brief}
                        balanceMinor={bal}
                        onSpent={() => {
                          loadBal();
                          load();
                        }}
                        product={data.brief.product ?? ""}
                      />
                    ))}
                  </ul>
                )}
              </>
            )}
            {data && tab === "posts" && <Posts d={data} />}
            {data && tab === "brief" && <BriefTab d={data} />}
          </div>
        </div>
      )}
    </div>
  );
}


function Dashboard({ d }: { d: LiveData }) {
  const money = (m: number) => `$${(m / 1e6).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  const b = d.brief;
  const noun = b.conversion ?? "customer";
  const valueMinor = (b.valueUsd ?? 0) * 1e6;
  const budgetMinor = (b.budgetUsd ?? 0) * 1e6;

  // Money: what is actually committed on chain (escrowed or settled).
  const live = d.deals.filter((x) => x.phase !== "slate");
  const spend = live.reduce((s, x) => s + Number(x.priceMinor), 0);
  const fee = (spend * 15) / 100;
  const total = spend + fee;
  const conv = live.reduce((s, x) => s + x.signups, 0);
  const slateConv = d.deals.reduce((s, x) => s + x.signups, 0);
  const per = conv > 0 ? spend / conv : 0;
  const value = conv * valueMinor;

  // Every negotiation, across every run, by how it ended.
  const results = d.runs.flatMap((r) => r.log.filter((e) => e.agent === "negotiator" && e.kind === "result"));
  const count = (re: RegExp) => results.filter((e) => re.test(e.text)).length;
  const outcomes: [string, number, string][] = [
    ["Agreed", count(/^agreed/), "good"],
    ["Held above ceiling", count(/^walked away/), "bad"],
    ["Refused", count(/declined/), "mid"],
    ["No reply", count(/no reply/), "light"],
  ];
  const negotiated = results.length;
  const outTotal = outcomes.reduce((s, o) => s + o[1], 0) || 1;

  const priced = d.runs.reduce((s, r) => s + r.log.filter((e) => e.agent === "pricer" && e.kind === "result").length, 0);
  const funnel: [string, number][] = [
    ["Scored", d.totals.scored],
    ["Priced", priced],
    ["Negotiated", negotiated],
    ["Agreed under ceiling", count(/^agreed/)],
    ["On the slate", d.deals.length],
    ["Escrowed", live.length],
    ["Paid", d.totals.settled],
  ];

  const txs = d.deals.reduce((s, x) => s + Object.entries(x.hashes).filter(([k, v]) => k !== "escrowedAt" && k !== "bloxmeta" && /^0x/.test(v)).length, 0);
  const governed = d.deals.filter((x) => x.hashes.bloxchain).length;
  const maxCeil = Math.max(...d.deals.map((x) => Number(x.ceilingMinor)), 1);

  return (
    <div className="dash">
      <div className="live__head">
        <h2>Dashboard</h2>
        <span className="mono">from this campaign's {d.runs.length} run{d.runs.length === 1 ? "" : "s"} and its transactions</span>
      </div>

      <div className="dash__kpis">
        <div className="dash__kpi">
          <span>Committed</span>
          <b>{money(total)}</b>
          <small>of {budgetMinor ? money(budgetMinor) : "no"} budget</small>
        </div>
        <div className="dash__kpi">
          <span>Projected {noun}s</span>
          <b>{conv}</b>
          <small>across {live.length} escrowed deal{live.length === 1 ? "" : "s"} · {slateConv} on the slate</small>
        </div>
        <div className="dash__kpi">
          <span>Cost per {noun}</span>
          <b className="is-good">{conv ? money(per) : "—"}</b>
          <small>worth {money(valueMinor)} each · before fee</small>
        </div>
        <div className="dash__kpi">
          <span>Projected value</span>
          <b>{money(value)}</b>
          <small>{total ? `${(value / total).toFixed(1)}× what it costs` : "nothing committed yet"}</small>
        </div>
      </div>

      <div className="dash__grid">
        <section className="dash__card">
          <h3>Budget</h3>
          <div className="dash__meter">
            <span className="ink" style={{ width: `${budgetMinor ? Math.min(100, (spend / budgetMinor) * 100) : 0}%` }} />
            <span className="grey" style={{ width: `${budgetMinor ? Math.min(100, (fee / budgetMinor) * 100) : 0}%` }} />
          </div>
          <div className="dash__legend">
            <span><i className="sw ink" />Creators {money(spend)}</span>
            <span><i className="sw grey" />Scout Bar fee {money(fee)}</span>
            <span>{budgetMinor ? Math.round((total / budgetMinor) * 100) : 0}% used</span>
          </div>
        </section>

        <section className="dash__card">
          <h3>Negotiation outcomes · {negotiated} creator{negotiated === 1 ? "" : "s"}</h3>
          <div className="dash__stack">
            {outcomes.map(([k, n, tone]) => (
              <span key={k} className={tone} style={{ flex: n }} title={`${k}: ${n}`} />
            ))}
          </div>
          <div className="dash__legend">
            {outcomes.map(([k, n, tone]) => (
              <span key={k}>
                <i className={`sw ${tone}`} />
                {k} {n} · {Math.round((n / outTotal) * 100)}%
              </span>
            ))}
          </div>
        </section>

        <section className="dash__card">
          <h3>Funnel</h3>
          <div className="dash__funnel">
            {funnel.map(([k, n]) => (
              <div key={k}>
                <span>{k}</span>
                <div>
                  <i style={{ width: `${(n / (funnel[0]?.[1] || 1)) * 100}%` }} />
                </div>
                <b>{n}</b>
              </div>
            ))}
          </div>
        </section>

        <section className="dash__card">
          <h3>On chain</h3>
          <div className="dash__chain">
            <div><b>{d.totals.settled}</b><span>deals settled on Hedera</span></div>
            <div><b>{live.length}</b><span>deals escrowed</span></div>
            <div><b>{governed}</b><span>Bloxchain approvals</span></div>
            <div><b>{txs}</b><span>transactions</span></div>
          </div>
          <a className="link-underline dim" href="/chain">See the contracts and topics</a>
        </section>

        <section className="dash__card dash__card--wide">
          <h3>Every deal against its ceiling</h3>
          {d.deals.length === 0 && <p className="live__empty">No deals yet. Run the agents, or ask the lead to adjust the brief.</p>}
          <div className="dash__deals">
            {d.deals.map((x) => (
              <div key={`${x.brief}:${x.handle}`} className="dash__row">
                <span className="dash__who">
                  {x.handle} <span className={`live__phase live__phase--${x.phase}`}>{x.phase === "slate" ? "quoted" : x.phase}</span>
                </span>
                <div className="dash__track">
                  <i style={{ width: `${(Number(x.priceMinor) / maxCeil) * 100}%` }} />
                  <em style={{ left: `${(Number(x.ceilingMinor) / maxCeil) * 100}%` }} />
                </div>
                <span className="mono">
                  {money(Number(x.priceMinor))} <span className="dim">/ {money(Number(x.ceilingMinor))}</span>
                </span>
                <span className="mono dim">
                  {money(Number(x.priceMinor) / Math.max(1, x.signups))} / {noun.split(" ").pop()}
                </span>
              </div>
            ))}
          </div>
          <div className="dash__legend">
            <span><i className="sw ink" />agreed price</span>
            <span><i className="sw tick" />ceiling</span>
          </div>
        </section>

        <section className="dash__card dash__card--wide">
          <h3>Runs</h3>
          <table className="live__table">
            <thead>
              <tr><th>Run</th><th>Brief</th><th>Scored</th><th>Agreed</th><th>Outcome</th></tr>
            </thead>
            <tbody>
              {d.runs.map((r, i) => (
                <tr key={r.id}>
                  <td className="mono">run {i + 1}</td>
                  <td className="mono">{r.brief ? `$${r.brief.valueUsd} · budget $${r.brief.budgetUsd}` : "—"}</td>
                  <td>{r.scored}</td>
                  <td>{r.agreed}</td>
                  <td>{r.done?.text ?? "in progress"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      </div>
    </div>
  );
}

function Posts({ d }: { d: LiveData }) {
  const posts = d.deals.filter((x) => x.delivery);
  return (
    <>
      <div className="live__head">
        <h2>Posts</h2>
        <span className="mono">delivered, checked, and paid from escrow</span>
      </div>
      {posts.length === 0 && <p className="live__empty">No deliveries yet. After a deal is escrowed, the delivery agent releases it here.</p>}
      <div className="live__posts">
        {posts.map((p) => (
          <div className="slate__paid" key={`${p.brief}:${p.handle}`}>
            <span className={`slate__mode slate__mode--${p.delivery!.mode}`}>
              {p.handle} · run {p.runNo} · {p.delivery!.mode === "verified" ? "verified delivery" : "simulated delivery: creator not contacted"}
            </span>
            <blockquote>
              {p.delivery!.postText}
              {p.delivery!.postUrl && (
                <a className="link-underline" href={p.delivery!.postUrl} target="_blank" rel="noreferrer"> view post</a>
              )}
            </blockquote>
            <div className="slate__flow mono">
              <span>escrow</span>
              <span className="slate__arrow">→ {usd(p.priceMinor)} →</span>
              <span>creator account {p.delivery!.creator?.slice(0, 6)}…{p.delivery!.creator?.slice(-4)}</span>
            </div>
            <span className="slate__links">
              <a className="link-underline mono" href={hash(p.delivery!.deliverTx)} target="_blank" rel="noreferrer">deliver</a>
              <a className="link-underline mono" href={hash(p.delivery!.settleTx)} target="_blank" rel="noreferrer">settle</a>
            </span>
          </div>
        ))}
      </div>
    </>
  );
}

function BriefTab({ d }: { d: LiveData }) {
  const b = d.brief;
  return (
    <>
      <div className="live__head">
        <h2>Brief</h2>
        <span className="mono">change it in the chat: "raise the budget to 50"</span>
      </div>
      <div className="brief-card live__brief">
        <div className="brief-card__row"><span>Product</span><span>{b.product ?? "—"}</span></div>
        <div className="brief-card__row"><span>Customer</span><span>{b.conversion ?? "—"}</span></div>
        <div className="brief-card__row"><span>Worth</span><span className="mono">{b.valueUsd !== undefined ? `$${b.valueUsd}` : "—"}</span></div>
        <div className="brief-card__row"><span>You keep</span><span className="mono">{b.keepPct}%</span></div>
        <div className="brief-card__row"><span>Budget</span><span className="mono">{b.budgetUsd !== undefined ? `$${b.budgetUsd.toLocaleString()}` : "—"}</span></div>
        <div className="brief-card__row brief-card__row--hot"><span>Ceiling</span><span className="mono">${ceilingPer(b).toFixed(2)} / {b.conversion ?? "customer"}</span></div>
      </div>
      <h3 className="live__sub">History</h3>
      <table className="live__table">
        <thead>
          <tr><th>Run</th><th>Worth</th><th>Budget</th><th>Keep</th></tr>
        </thead>
        <tbody>
          {d.runs.map((r, i) => (
            <tr key={r.id}>
              <td className="mono">run {i + 1}</td>
              <td className="mono">{r.brief?.valueUsd !== undefined ? `$${r.brief.valueUsd}` : "—"}</td>
              <td className="mono">{r.brief?.budgetUsd !== undefined ? `$${r.brief.budgetUsd}` : "—"}</td>
              <td className="mono">{r.brief ? `${r.brief.keepPct}%` : "—"}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}
