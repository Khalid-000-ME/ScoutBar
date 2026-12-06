"use client";

import { useCallback, useEffect, useRef, useState } from "react";

/**
 * One deal from an agent run, taken on chain.
 *
 * "Approve & escrow" sends three real transactions on Hedera testnet: the
 * agent's quote at the negotiated price under the computed ceiling, the
 * business's approval, and the USDC escrow. Delivery and payout are a
 * separate step, after the creator's post is checked.
 */

export interface SlateRow {
  handle: string;
  priceMinor: string;
  ceilingMinor: string;
  signups: number;
}

interface Delivery {
  mode: "verified" | "simulated";
  postUrl?: string;
  postText: string;
  deliverTx: string;
  settleTx: string;
  creator?: string;
  creatorBefore?: string;
  creatorAfter?: string;
}

type Phase = "idle" | "quote" | "approve" | "escrow" | "escrowed" | "verify" | "deliver" | "settle" | "settled";

const usd = (minor: string | number) => `$${(Number(minor) / 1e6).toFixed(2)}`;
const tx = (h: string, k?: string) =>
  k === "bloxmeta" ? `/api/bloxmeta/${h}` : k === "bloxchain" ? `https://sepolia.etherscan.io/tx/${h}` : `https://hashscan.io/testnet/transaction/${h}`;

export function SlateDeal({ row, brief, balanceMinor, onSpent, product }: { row: SlateRow; brief: string; balanceMinor: number | null; onSpent: () => void; product: string }) {
  const run = `${brief}:${row.handle}`;
  const key = `scoutbar.deal.${run}`;
  const [phase, setPhase] = useState<Phase>("idle");
  const [hashes, setHashes] = useState<Record<string, string>>({});
  const [err, setErr] = useState<string | null>(null);
  const governed = useRef<string | null>(null);
  const meta = useRef<string | null>(null);
  const justEscrowed = useRef(false);
  const [delivery, setDelivery] = useState<Delivery | null>(null);

  // A deal taken on chain stays taken across reloads.
  useEffect(() => {
    const saved = localStorage.getItem(key);
    if (saved) {
      const s = JSON.parse(saved) as { phase: Phase; hashes: Record<string, string>; delivery?: Delivery };
      setPhase(s.phase);
      setHashes(s.hashes);
      if (s.delivery) setDelivery(s.delivery);
    }
  }, [key]);
  const persist = (p: Phase, h: Record<string, string>) => localStorage.setItem(key, JSON.stringify({ phase: p, hashes: h }));

  const total = (Number(row.priceMinor) * 115) / 100;
  const short = balanceMinor !== null && total > balanceMinor;

  const call = async (step: string, extra: Record<string, unknown> = {}) => {
    const res = await fetch(`/api/live/${step}`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        run,
        brief,
        price: Number(row.priceMinor) / 1e6,
        ceiling: Number(row.ceilingMinor) / 1e6,
        campaign: brief,
        label: `Agent deal · ${row.handle} · ${usd(row.priceMinor)}`,
        ...extra,
      }),
    });
    const data = (await res.json()) as { hash?: string; error?: string; governedTx?: string; bloxmeta?: string };
    if (!res.ok || !data.hash) throw new Error(data.error ?? "the call failed");
    if (data.governedTx) governed.current = data.governedTx;
    if (data.bloxmeta) meta.current = data.bloxmeta;
    return data.hash;
  };

  const escrow = useCallback(async () => {
    setErr(null);
    const h: Record<string, string> = {};
    try {
      for (const step of ["quote", "approve", "escrow"] as const) {
        setPhase(step);
        h[step] = await call(step, step === "approve" ? { governed: true } : {});
        if (step === "approve" && governed.current) h.bloxchain = governed.current;
        if (step === "approve" && meta.current) h.bloxmeta = meta.current;
        setHashes({ ...h });
      }
      h.escrowedAt = String(Date.now());
      setHashes({ ...h });
      justEscrowed.current = true;
      setPhase("escrowed");
      persist("escrowed", h);
      onSpent();
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
      setPhase("idle");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [row, brief]);

  /** The delivery agent: finds or (for a simulated creator) produces the post, records it, releases the escrow. */
  const deliver = useCallback(async () => {
    setErr(null);
    setPhase("verify");
    try {
      const res = await fetch("/api/delivery", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          run,
          brief,
          handle: row.handle,
          product,
          escrowedAt: Number(hashes.escrowedAt) || undefined,
          label: `Agent deal · ${row.handle} · ${usd(row.priceMinor)}`,
        }),
      });
      const d = (await res.json()) as Delivery & { error?: string };
      if (!res.ok || d.error) throw new Error(d.error ?? "delivery failed");
      const h = { ...hashes, deliver: d.deliverTx, settle: d.settleTx };
      setHashes(h);
      setDelivery(d);
      setPhase("settled");
      localStorage.setItem(key, JSON.stringify({ phase: "settled", hashes: h, delivery: d }));
      onSpent();
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
      setPhase("escrowed");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hashes, row, brief, product]);

  // Right after escrow, the delivery agent takes over.
  const autoRan = useRef(false);
  useEffect(() => {
    if (phase === "escrowed" && justEscrowed.current && !autoRan.current) {
      autoRan.current = true;
      void deliver();
    }
  }, [phase, deliver]);

  const busy = ["quote", "approve", "escrow", "verify", "deliver", "settle"].includes(phase);

  return (
    <li className="slate__row">
      <div className="slate__main">
        <span className="slate__handle">{row.handle}</span>
        <span className="slate__fig mono">
          {usd(row.priceMinor)} <i>under {usd(row.ceilingMinor)}</i>
        </span>
        <span className="slate__sub mono">{row.signups} projected signups · escrow {usd(total)}</span>
      </div>

      <div className="slate__act">
        {phase === "idle" && (
          <>
            <button type="button" className="btn btn--sm" disabled={short} onClick={() => void escrow()}>
              Approve &amp; escrow
            </button>
            {short && <span className="slate__note">needs {usd(total)} USDC, wallet has {usd(balanceMinor ?? 0)}</span>}
          </>
        )}
        {busy && (
          <span className="slate__busy">
            <span className="spin" /> {phase === "approve" ? "approve · Bloxchain review, then Hedera" : phase}
          </span>
        )}
        {(phase === "escrowed" || phase === "settled") && (
          <span className="slate__links">
            {Object.entries(hashes).filter(([k]) => k !== "escrowedAt").map(([k, h]) => (
              <a key={k} href={tx(h, k)} target="_blank" rel="noreferrer" className="link-underline mono">
                {k === "bloxmeta" ? ".bloxmeta.json" : k}
              </a>
            ))}
          </span>
        )}
      </div>

      {phase === "escrowed" && (
        <div className="slate__deliver">
          <span className="slate__note">USDC is held in escrow until the post is delivered.</span>
          <button type="button" className="btn btn--sm btn--ghost" onClick={() => void deliver()}>
            Run the delivery agent
          </button>
        </div>
      )}
      {phase === "verify" && (
        <span className="slate__busy slate__wide">
          <span className="spin" /> delivery agent: looking for the post, then releasing the escrow
        </span>
      )}
      {phase === "settled" && delivery && (
        <div className="slate__paid">
          <span className={`slate__mode slate__mode--${delivery.mode}`}>
            {delivery.mode === "verified" ? "Verified delivery" : "Simulated delivery: the creator was not contacted, so the creator agent wrote the post"}
          </span>
          <blockquote>
            {delivery.postText}
            {delivery.postUrl && (
              <a className="link-underline" href={delivery.postUrl} target="_blank" rel="noreferrer"> view post</a>
            )}
          </blockquote>
          <div className="slate__flow mono">
            <span>escrow</span>
            <span className="slate__arrow">→ {usd(row.priceMinor)} →</span>
            <span>
              creator account{" "}
              <a className="link-underline" href={`https://hashscan.io/testnet/account/${delivery.creator}`} target="_blank" rel="noreferrer">
                {delivery.creator?.slice(0, 6)}…{delivery.creator?.slice(-4)}
              </a>
            </span>
          </div>
          <span className="slate__bal mono">
            creator balance {usd(delivery.creatorBefore ?? "0")} → <b>{usd(delivery.creatorAfter ?? "0")}</b> USDC · 15% fee taken in the same transaction
          </span>
        </div>
      )}
      {phase === "settled" && !delivery && <span className="slate__ok">Settled: creator paid {usd(row.priceMinor)}, fee taken, on chain.</span>}
      {err && <span className="slate__err">{err}</span>}
    </li>
  );
}
