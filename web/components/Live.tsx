"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Beacon } from "@/components/Beacon";

/**
 * The demo, wired all the way down.
 *
 * Five buttons, five real transactions on Hedera testnet, against the
 * contracts in deployments/296.json. Nothing here is simulated: the state
 * under each step is read back from the chain after every call, so if a
 * transaction fails the screen says the revert reason the contract gave
 * rather than a message this page made up.
 *
 * The order is the product's order and the buttons enforce it, because the
 * contract does. You cannot escrow what has not been approved, and the page
 * would rather grey a button out than let someone discover that by being
 * shown an error in front of an audience.
 */

interface State {
  configured: boolean;
  dealKey?: string;
  state?: string;
  priceMinor?: string;
  ceilingMinor?: string;
  escrowHolds?: string;
  creatorHas?: string;
  agent?: string;
  business?: string;
  escrowAddress?: string;
  creatorAddress?: string;
}

const STEPS = [
  { id: "quote", label: "Quote", who: "agent", after: "quoted", from: "none", what: "$42.00, under a $58.80 ceiling the agent computed before contacting anyone." },
  { id: "approve", label: "Approve", who: "business", after: "approved", from: "quoted", what: "Only the business may. The agent's own attempt reverts with NotBusiness." },
  { id: "escrow", label: "Escrow", who: "treasury", after: "escrowed", from: "approved", what: "$48.30 of USDC leaves the treasury — the price plus the 15% fee — and the contract holds it." },
  { id: "deliver", label: "Mark delivered", who: "agent", after: "delivered", from: "escrowed", what: "The post's hash is written on chain. No money moves on this step." },
  { id: "settle", label: "Settle", who: "anyone", after: "settled", from: "delivered", what: "Permissionless. The creator is paid and the fee taken in one transaction." },
] as const;

const usd = (minor?: string) => (minor === undefined ? "—" : `$${(Number(minor) / 1e6).toFixed(2)}`);
const tx = (h: string) => `https://hashscan.io/testnet/transaction/${h}`;

export function Live() {
  // Fixed on the server, replaced on mount. Seeding this from Date.now() at
  // first render makes the server and the client disagree about what they
  // rendered, and React throws the whole tree away rather than hydrate it.
  const [run, setRun] = useState("—");
  const [s, setS] = useState<State>({ configured: true });
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [hashes, setHashes] = useState<Record<string, string>>({});
  const logRef = useRef<HTMLDivElement>(null);

  const refresh = useCallback(async (r: string) => {
    const res = await fetch(`/api/live/state?run=${r}`, { cache: "no-store" });
    setS(await res.json());
  }, []);

  useEffect(() => {
    setRun(String(Date.now()).slice(-6));
  }, []);

  useEffect(() => {
    if (run !== "\u2014") void refresh(run);
  }, [run, refresh]);

  const fire = useCallback(
    async (id: string) => {
      setBusy(id);
      setErr(null);
      try {
        const res = await fetch(`/api/live/${id}`, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ run }),
        });
        const data = await res.json();
        if (!res.ok) {
          setErr(data.error ?? "the call failed");
        } else {
          setHashes((h) => ({ ...h, [id]: data.hash }));
          setS({ configured: true, ...data.state });
        }
      } catch (e) {
        setErr(e instanceof Error ? e.message : "the call failed");
      } finally {
        setBusy(null);
      }
    },
    [run],
  );

  if (s.configured === false) {
    return (
      <div className="pane__pad">
        <h1 className="pane__h">Not wired up here.</h1>
        <p className="pane__lede">
          This page needs <span className="mono">web/.env.local</span> with the deployed addresses and
          two testnet keys. See <span className="mono">docs/DEPLOYING.md</span>.
        </p>
      </div>
    );
  }

  const current = s.state ?? "none";
  const done = (id: string) => Boolean(hashes[id]);
  const idx = STEPS.findIndex((x) => x.from === current);

  return (
    <div className="pane__pad" ref={logRef}>
      <h1 className="pane__h">One deal, on chain, now.</h1>
      <p className="pane__lede">
        Five transactions on Hedera testnet against the deployed escrow. Each button is signed by the
        role the contract requires, and the figures below are read back from the chain after every
        step.
      </p>

      <div className="figs">
        <div className="fig">
          <span className="fig__k">Deal state</span>
          <span className="fig__v" style={{ color: current === "settled" ? "var(--refund)" : undefined }}>
            {current}
          </span>
          <span className="fig__n">read from the contract</span>
        </div>
        <div className="fig">
          <span className="fig__k">Price</span>
          <span className="fig__v">{usd(s.priceMinor)}</span>
          <span className="fig__n">ceiling {usd(s.ceilingMinor)}</span>
        </div>
        <div className="fig">
          <span className="fig__k">Held in escrow</span>
          <span className="fig__v">{usd(s.escrowHolds)}</span>
          <span className="fig__n">the contract&rsquo;s own balance</span>
        </div>
        <div className="fig">
          <span className="fig__k">Creator has</span>
          <span className="fig__v" style={{ color: "var(--refund)" }}>
            {usd(s.creatorHas)}
          </span>
          <span className="fig__n">all deals, all time</span>
        </div>
      </div>

      <div className="card">
        <div className="card__h">
          <span>The sequence</span>
          <span>
            run {run} ·{" "}
            <button
              type="button"
              className="link-underline"
              style={{ background: "none", border: 0, color: "inherit", font: "inherit", cursor: "pointer" }}
              onClick={() => {
                setRun(String(Date.now()).slice(-6));
                setHashes({});
                setErr(null);
              }}
            >
              start a fresh deal
            </button>
          </span>
        </div>

        <div className="pairs">
          {STEPS.map((step, i) => {
            const ready = step.from === current && !busy;
            const past = done(step.id) || i < idx;
            return (
              <div className="pair" key={step.id} style={{ gridTemplateColumns: "12rem minmax(0,1fr)" }}>
                <div>
                  <button
                    type="button"
                    className={ready ? "btn" : "btn btn--ghost"}
                    disabled={!ready}
                    onClick={() => void fire(step.id)}
                    style={{
                      height: "var(--control-s)",
                      fontSize: "var(--t-xs)",
                      width: "100%",
                      opacity: ready || past ? 1 : 0.4,
                    }}
                  >
                    {busy === step.id ? "sending…" : past ? `${step.label} ✓` : step.label}
                  </button>
                  <div className="mono" style={{ fontSize: "0.625rem", color: "var(--text-faint)", marginTop: 6 }}>
                    signed by {step.who}
                  </div>
                </div>
                <div style={{ minWidth: 0 }}>
                  <div className="pair__v">{step.what}</div>
                  {hashes[step.id] && (
                    <div className="mono" style={{ fontSize: "0.625rem", marginTop: 6, wordBreak: "break-all" }}>
                      <a className="link-underline" href={tx(hashes[step.id] as string)} target="_blank" rel="noreferrer">
                        {hashes[step.id]}
                      </a>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {busy && (
          <div className="card__b" style={{ borderTop: "1px solid var(--line)" }}>
            <Beacon label={`waiting for the ${busy} transaction to be mined`} />
          </div>
        )}

        {err && (
          <div className="card__b" style={{ borderTop: "1px solid var(--line)", color: "var(--forfeit)" }}>
            <p className="mono" style={{ fontSize: "var(--t-xs)" }}>
              {err}
            </p>
          </div>
        )}
      </div>

      <div className="card">
        <div className="card__h">
          <span>Who is who</span>
        </div>
        <div className="pairs">
          {[
            ["business", s.business, "The only address that can approve. Immutable."],
            ["agent", s.agent, "Quotes and marks delivered. Cannot move money."],
            ["escrow", s.escrowAddress, "Holds the USDC between approval and a verified post."],
            ["creator", s.creatorAddress, "Paid by settle, and by nothing else."],
          ].map(([k, v, note]) => (
            <div className="pair" key={k as string}>
              <div>
                <div className="pair__k">{k}</div>
                <div className="mono" style={{ fontSize: "0.625rem", color: "var(--text-faint)", marginTop: 4, wordBreak: "break-all" }}>
                  {v ?? "—"}
                </div>
              </div>
              <span className="pair__v">{note}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
