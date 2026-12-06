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

function Stat({ k, v, hot }: { k: string; v: string; hot?: boolean }) {
  return (
    <div className={`live__stat${hot ? " is-hot" : ""}`}>
      <b>{v}</b>
      <span>{k}</span>
    </div>
  );
}

function Dashboard({ d }: { d: LiveData }) {
  const t = d.totals;
  const cps = t.signups > 0 ? usd(t.escrowedMinor / 1.15 / t.signups) : "—";
  return (
    <>
      <div className="live__head">
        <h2>Dashboard</h2>
        <span className="mono">from this campaign's runs and transactions</span>
      </div>
      <div className="live__stats">
        <Stat k="agent runs" v={String(t.runs)} />
        <Stat k="creators scored" v={String(t.scored)} />
        <Stat k="deals on the slate" v={String(t.onSlate)} />
        <Stat k="escrowed on Hedera" v={String(t.escrowed)} />
        <Stat k="settled and paid" v={String(t.settled)} hot />
      </div>
      <div className="live__stats">
        <Stat k="USDC committed (price + fee)" v={usd(t.escrowedMinor)} />
        <Stat k="paid to creators" v={usd(t.paidMinor)} hot />
        <Stat k="Scout Bar fees (15%)" v={usd(t.feesMinor)} />
        <Stat k="projected signups bought" v={String(t.signups)} />
        <Stat k="cost per projected signup" v={cps} />
      </div>
      <h3 className="live__sub">Runs</h3>
      <table className="live__table">
        <thead>
          <tr><th>Run</th><th>Scored</th><th>Agreed</th><th>Outcome</th></tr>
        </thead>
        <tbody>
          {d.runs.map((r, i) => (
            <tr key={r.id}>
              <td className="mono">run {i + 1}</td>
              <td>{r.scored}</td>
              <td>{r.agreed}</td>
              <td>{r.done?.text ?? "in progress"}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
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
