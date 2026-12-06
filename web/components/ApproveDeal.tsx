"use client";

import { useCallback, useState } from "react";
import { Beacon } from "@/components/Beacon";

/**
 * Approving, for real.
 *
 * One button. Behind it are four transactions on Hedera testnet - approve,
 * escrow, the delivery record and the settlement - because that is the
 * sequence a single human decision actually sets off, and splitting it into
 * four buttons made the person operate the contract instead of deciding.
 *
 * What is shown while it runs is the step it is on. What is shown after is
 * the hash. Nothing else.
 */

const STEPS = ["approve", "escrow", "deliver", "settle"] as const;

export function ApproveDeal({ priceUsd, ceilingUsd }: { priceUsd: number; ceilingUsd: number }) {
  const [run] = useState(() => String(Math.floor(Math.random() * 1e6)));
  const [at, setAt] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [hash, setHash] = useState<string | null>(null);

  const go = useCallback(async () => {
    setErr(null);
    try {
      // The quote has to exist on chain before it can be approved, so the
      // agent's own step runs first and silently: it is not the person's.
      for (const step of ["quote", ...STEPS] as const) {
        setAt(step);
        const res = await fetch(`/api/live/${step}`, {
          method: "POST",
          headers: { "content-type": "application/json" },
          // The quote's own ceiling: without it the route's default would refuse most prices.
          body: JSON.stringify({ run, price: priceUsd, ceiling: ceilingUsd }),
        });
        const data = await res.json();
        if (!res.ok) {
          setErr(data.error ?? "the call failed");
          setAt(null);
          return;
        }
        setHash(data.hash);
      }
      setDone(true);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "the call failed");
    } finally {
      setAt(null);
    }
  }, [priceUsd, ceilingUsd, run]);

  if (done) {
    return (
      <div className="act">
        <span className="tag tag--good">settled</span>
        {hash && (
          <a className="act__note link-underline" href={`https://hashscan.io/testnet/transaction/${hash}`} target="_blank" rel="noreferrer">
            view on HashScan
          </a>
        )}
      </div>
    );
  }

  return (
    <div className="act">
      <button type="button" className="btn" onClick={() => void go()} disabled={at !== null}>
        Approve ${priceUsd.toFixed(2)}
      </button>
      {at ? <Beacon label={at} /> : <span className="act__note">Hedera testnet</span>}
      {err && (
        <span className="act__note" style={{ color: "var(--forfeit)" }}>
          {err}
        </span>
      )}
    </div>
  );
}
