"use client";

import { useCallback, useEffect, useState } from "react";
import type { Address } from "viem";
import { chainFor, connect, stake, type Quote } from "@/lib/stake";

/**
 * The staking page.
 *
 * This is the one screen a stranger sees before they are allowed to say
 * anything, so it has one job beyond taking the money: tell them, before they
 * pay, exactly what will be judged and what gets their deposit back. A gate that
 * takes $0.50 and then surprises someone with a forfeit is a toll with a worse
 * reputation.
 *
 * The token arrives in the URL fragment. That is not cosmetic - a fragment is
 * never sent to a server, so it stays out of access logs and out of the Referer
 * header on every asset this page loads. It is read once, then stripped from the
 * address bar so it does not sit in history or get pasted into a group chat by
 * someone sharing "the link".
 */

type Phase = "loading" | "ready" | "working" | "done" | "error";

export default function StakePage() {
  const [token, setToken] = useState<string | null>(null);
  const [quote, setQuote] = useState<Quote | null>(null);
  const [phase, setPhase] = useState<Phase>("loading");
  const [step, setStep] = useState("");
  const [error, setError] = useState("");
  const [account, setAccount] = useState<Address | null>(null);
  const [txHash, setTxHash] = useState<string | null>(null);

  const api = process.env.NEXT_PUBLIC_BOT_API ?? "";

  useEffect(() => {
    const fromHash = window.location.hash.replace(/^#/, "");
    if (!fromHash) {
      setPhase("error");
      setError("This link is missing its token. Ask the bot for a new one with /start.");
      return;
    }
    setToken(fromHash);

    // Out of the address bar, so it is not in history and not in whatever gets
    // pasted when someone shares "the link to stake".
    history.replaceState(null, "", window.location.pathname);

    void (async () => {
      try {
        const response = await fetch(`${api}/api/quote`, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ stakeToken: fromHash }),
        });
        const data = (await response.json()) as Quote & { error?: string };
        if (!response.ok) throw new Error(data.error ?? "Could not load this group.");
        setQuote(data);
        setPhase("ready");
      } catch (caught) {
        setPhase("error");
        setError(caught instanceof Error ? caught.message : String(caught));
      }
    })();
  }, [api]);

  const run = useCallback(async () => {
    if (!quote || !token) return;
    setPhase("working");
    setError("");
    try {
      setStep("Connecting your wallet");
      const addr = account ?? (await connect(chainFor(quote.chainId)));
      setAccount(addr);

      const result = await stake(quote, addr, setStep);
      setTxHash(result.txHash);

      setStep("Telling the group you are cleared to post");
      const response = await fetch(`${api}/api/staked`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          stakeToken: token,
          escrowId: result.escrowId,
          walletAddr: addr,
        }),
      });
      if (!response.ok) {
        const data = (await response.json()) as { error?: string };
        // The money is already in escrow at this point, so the worst case is
        // that it sits there until the SLA lapses and `expire()` returns it.
        // Saying so is better than an error that reads like the deposit is lost.
        throw new Error(
          `${data.error ?? "The group could not be told about your deposit."} Your deposit is in escrow and returns automatically if this is not resolved before the deadline.`,
        );
      }
      setPhase("done");
    } catch (caught) {
      setPhase("error");
      setError(caught instanceof Error ? caught.message : String(caught));
    }
  }, [quote, token, account, api]);

  const stakeText = quote ? `$${(Number(quote.stakeMinor) / 1e6).toFixed(2)}` : "";

  return (
    <main style={{ minHeight: "100svh", display: "grid", placeItems: "center", padding: "var(--s-5)" }}>
      <div style={{ width: "100%", maxWidth: 520 }}>
        <a
          href="/"
          className="hero-face"
          style={{
            fontSize: "var(--t-lg)",
            display: "inline-block",
            marginBottom: "var(--s-6)",
            color: "var(--text)",
          }}
        >
          Pail
        </a>

        {phase === "loading" && (
          <p className="mono" style={{ color: "var(--text-faint)", fontSize: "var(--t-sm)" }}>
            Reading the group&rsquo;s terms&hellip;
          </p>
        )}

        {quote && phase !== "loading" && (
          <div
            style={{
              border: "1px solid var(--line)",
              borderRadius: "var(--r-lg)",
              background: "var(--ink-850)",
              overflow: "hidden",
            }}
          >
            <div style={{ padding: "var(--s-5)", borderBottom: "1px solid var(--line)" }}>
              <p className="eyebrow" style={{ marginBottom: "var(--s-2)" }}>
                First message in
              </p>
              <h1 style={{ fontSize: "var(--t-xl)", marginBottom: "var(--s-2)" }}>{quote.title}</h1>
              <p className="mono" style={{ fontSize: "var(--t-xs)", color: "var(--text-faint)" }}>
                {quote.ensName}
              </p>
            </div>

            <div style={{ padding: "var(--s-5)", display: "grid", gap: "var(--s-4)" }}>
              <Row label="Deposit" value={`${stakeText} USDC`} />
              <Row
                label="Refunded if"
                value="you wrote it yourself, for this group"
                tone="refund"
              />
              <Row
                label="Forfeited if"
                value="it is a shill, a scam, or a pasted template"
                tone="forfeit"
              />
              <Row
                label="Returned automatically"
                value={`if nobody judges it within ${Math.round(quote.slaSeconds / 60)} minutes`}
              />

              {quote.topics && <Row label="On topic here" value={quote.topics} />}
              {quote.rules && (
                <div>
                  <p
                    className="mono"
                    style={{
                      fontSize: "0.6875rem",
                      textTransform: "uppercase",
                      letterSpacing: "0.06em",
                      color: "var(--text-faint)",
                      marginBottom: 4,
                    }}
                  >
                    Rules the judge is held to
                  </p>
                  <p style={{ fontSize: "var(--t-sm)", color: "var(--text-dim)", lineHeight: 1.6 }}>
                    {quote.rules}
                  </p>
                </div>
              )}
            </div>

            <div style={{ padding: "var(--s-5)", borderTop: "1px solid var(--line)" }}>
              {phase === "done" ? (
                <div>
                  <p style={{ color: "var(--refund)", fontWeight: 600, marginBottom: "var(--s-3)" }}>
                    Deposit placed. Go and write your message.
                  </p>
                  <p
                    style={{
                      fontSize: "var(--t-sm)",
                      color: "var(--text-dim)",
                      lineHeight: 1.6,
                      marginBottom: "var(--s-4)",
                    }}
                  >
                    Post it in {quote.title}. It is held while an agent reads it, then it appears
                    and your {stakeText} comes back &mdash; or it does not, and you will be told
                    exactly why.
                  </p>
                  {txHash && (
                    <a
                      className="mono link-underline"
                      href={`${chainFor(quote.chainId).blockExplorers?.default.url}/transaction/${txHash}`}
                      target="_blank"
                      rel="noreferrer"
                      style={{ fontSize: "var(--t-xs)", color: "var(--accent)" }}
                    >
                      View the deposit on HashScan
                    </a>
                  )}
                </div>
              ) : (
                <>
                  <button
                    type="button"
                    className="btn"
                    onClick={() => void run()}
                    disabled={phase === "working"}
                    style={{ width: "100%" }}
                  >
                    {phase === "working" ? step || "Working…" : `Deposit ${stakeText}`}
                  </button>
                  <p
                    style={{
                      marginTop: "var(--s-3)",
                      fontSize: "var(--t-xs)",
                      color: "var(--text-faint)",
                      lineHeight: 1.6,
                    }}
                  >
                    Two transactions: an approval for exactly {stakeText}, then the deposit. Never
                    an unlimited approval.
                  </p>
                </>
              )}

              {error && (
                <p
                  style={{
                    marginTop: "var(--s-4)",
                    fontSize: "var(--t-sm)",
                    color: "var(--forfeit)",
                    lineHeight: 1.6,
                  }}
                >
                  {error}
                </p>
              )}
            </div>
          </div>
        )}

        {!quote && phase === "error" && (
          <p style={{ color: "var(--forfeit)", fontSize: "var(--t-sm)", lineHeight: 1.6 }}>{error}</p>
        )}
      </div>
    </main>
  );
}

function Row({
  label,
  value,
  tone,
}: {
  label: string;
  value: string;
  tone?: "refund" | "forfeit";
}) {
  return (
    <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 11ch) minmax(0, 1fr)", gap: "var(--s-4)" }}>
      <span
        className="mono"
        style={{
          fontSize: "0.6875rem",
          textTransform: "uppercase",
          letterSpacing: "0.06em",
          color: "var(--text-faint)",
          paddingTop: 2,
        }}
      >
        {label}
      </span>
      <span
        style={{
          fontSize: "var(--t-sm)",
          lineHeight: 1.55,
          color: tone ? `var(--${tone})` : "var(--text)",
        }}
      >
        {value}
      </span>
    </div>
  );
}
