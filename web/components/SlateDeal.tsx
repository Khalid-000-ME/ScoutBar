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
  const [url, setUrl] = useState("");
  const [check, setCheck] = useState<string | null>(null);
  const governed = useRef<string | null>(null);
  const meta = useRef<string | null>(null);

  // A deal taken on chain stays taken across reloads.
  useEffect(() => {
    const saved = localStorage.getItem(key);
    if (saved) {
      const s = JSON.parse(saved) as { phase: Phase; hashes: Record<string, string> };
      setPhase(s.phase);
      setHashes(s.hashes);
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
      setPhase("escrowed");
      persist("escrowed", h);
      onSpent();
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
      setPhase("idle");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [row, brief]);

  const deliver = useCallback(async () => {
    setErr(null);
    setCheck(null);
    try {
      setPhase("verify");
      const v = await fetch("/api/verify", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ url, handle: row.handle, product, escrowedAt: Number(hashes.escrowedAt) || undefined }),
      }).then((r) => r.json() as Promise<{ ok: boolean; reason: string; contentHash?: string }>);
      setCheck(v.reason);
      if (!v.ok || !v.contentHash) {
        setPhase("escrowed");
        return;
      }
      const h = { ...hashes };
      setPhase("deliver");
      h.deliver = await call("deliver", { postUrl: url, postHash: v.contentHash });
      setHashes({ ...h });
      setPhase("settle");
      h.settle = await call("settle");
      setHashes({ ...h });
      setPhase("settled");
      persist("settled", h);
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
      setPhase("escrowed");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [url, hashes, row, brief]);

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
          <input className="field" placeholder="Paste the creator's post URL (Bluesky)" value={url} onChange={(e) => setUrl(e.target.value)} />
          <button type="button" className="btn btn--sm btn--ghost" disabled={!url} onClick={() => void deliver()}>
            Verify &amp; release
          </button>
        </div>
      )}
      {phase === "settled" && <span className="slate__ok">Settled: creator paid {usd(row.priceMinor)}, fee taken, on chain.</span>}
      {check && phase !== "settled" && <span className="slate__note">{check}</span>}
      {err && <span className="slate__err">{err}</span>}
    </li>
  );
}
