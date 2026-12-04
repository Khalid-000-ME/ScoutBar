"use client";

import { useEffect, useState } from "react";
import { useInView } from "./Reveal";

/**
 * The opening beat: a group filling up with strangers who want something.
 *
 * This is a demonstration, not a statistic. Every line is a shape of message
 * anybody who runs a crypto Telegram group will recognise, and the counter
 * counts what it is showing - nothing here is presented as research, because an
 * invented number would be the easiest thing on the page to disprove.
 *
 * The point it has to make visually: not one of these is caught by a CAPTCHA.
 * They are all typed by hand, or by something that types like a hand.
 */

const INCOMING: { from: string; text: string; tell: string }[] = [
  { from: "crypto_maria", text: "Hello dear, I came across this group and wanted to connect with like-minded people.", tell: "passed the captcha" },
  { from: "defi_alpha_calls", text: "Join our VIP signals group. 87% win rate last month. Limited spots.", tell: "passed the captcha" },
  { from: "GroupAdmin_Support", text: "We detected an issue with your wallet. Verify your seed phrase to restore access.", tell: "passed the captcha" },
  { from: "growth_sam", text: "Great project! Our agency has grown 200+ communities. Happy to share our deck.", tell: "passed the captcha" },
  { from: "hbarx_official", text: "Presale live NOW. Early buyers get 3x bonus. Don't miss this one.", tell: "passed the captcha" },
  { from: "nft_jess", text: "hi", tell: "passed the captcha" },
  { from: "blockchain_dev_99", text: "I have 5 years experience in community management. Please DM to discuss.", tell: "passed the captcha" },
];

export function PainInbox() {
  const [ref, inView] = useInView<HTMLDivElement>(0.35);
  const [count, setCount] = useState(0);

  useEffect(() => {
    if (!inView) {
      setCount(0);
      return;
    }
    if (count >= INCOMING.length) return;
    const timer = setTimeout(() => setCount((value) => value + 1), count === 0 ? 220 : 520);
    return () => clearTimeout(timer);
  }, [inView, count]);

  const shown = INCOMING.slice(0, count);

  return (
    <div ref={ref} style={{ display: "grid", gap: "var(--s-4)" }}>
      <div
        style={{
          border: "1px solid var(--line)",
          borderRadius: "var(--r-lg)",
          background: "var(--ink-850)",
          overflow: "hidden",
        }}
      >
        {/* chat header, so it is immediately legible as a group */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            padding: "12px 16px",
            borderBottom: "1px solid var(--line)",
            background: "var(--ink-800)",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <span
              aria-hidden="true"
              style={{
                width: 26,
                height: 26,
                borderRadius: "50%",
                background: "var(--ink-600)",
                border: "1px solid var(--line)",
              }}
            />
            <div>
              <div style={{ fontSize: "var(--t-sm)", fontWeight: 600 }}>Any crypto group</div>
              <div className="mono" style={{ fontSize: "var(--t-xs)", color: "var(--text-faint)" }}>
                4,812 members
              </div>
            </div>
          </div>
          <span
            className="mono"
            style={{ fontSize: "var(--t-xs)", color: "var(--forfeit)" }}
            aria-live="polite"
          >
            {count} new from strangers
          </span>
        </div>

        {/* the messages */}
        <ul style={{ listStyle: "none", margin: 0, padding: "var(--s-3)", display: "grid", gap: 8, minHeight: 330 }}>
          {shown.map((message, index) => (
            <li
              key={message.from}
              style={{
                display: "grid",
                gap: 3,
                padding: "9px 12px",
                borderRadius: "var(--r-md)",
                background: "var(--ink-800)",
                border: "1px solid var(--line)",
                animation: "pail-slide 0.42s var(--ease) both",
                animationDelay: `${index * 0.03}s`,
              }}
            >
              <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: 10 }}>
                <span className="mono" style={{ fontSize: "var(--t-xs)", color: "var(--accent)" }}>
                  @{message.from}
                </span>
                <span
                  className="mono"
                  style={{ fontSize: "0.6875rem", color: "var(--text-faint)", whiteSpace: "nowrap" }}
                >
                  {message.tell}
                </span>
              </div>
              <p style={{ fontSize: "var(--t-xs)", color: "var(--text-dim)", margin: 0, lineHeight: 1.5 }}>
                {message.text}
              </p>
            </li>
          ))}
        </ul>
      </div>

      <p className="mono" style={{ fontSize: "var(--t-xs)", color: "var(--text-faint)", margin: 0 }}>
        Every one of these is typed by a human, or by something that types like one.
      </p>

      <style>{`
        @keyframes pail-slide {
          from { opacity: 0; transform: translateY(-8px); }
          to { opacity: 1; transform: none; }
        }
      `}</style>
    </div>
  );
}

/**
 * A number that counts up when it comes into view.
 *
 * Only used for values that are actually true - the cost of a judgment, the
 * break-even rate, what a cleared member pays - so the emphasis is earned.
 */
export function BigNumber({
  value,
  prefix = "",
  suffix = "",
  decimals = 0,
  label,
  note,
  tone = "neutral",
}: {
  value: number;
  prefix?: string;
  suffix?: string;
  decimals?: number;
  label: string;
  note?: string;
  tone?: "neutral" | "refund" | "forfeit";
}) {
  const [ref, inView] = useInView<HTMLDivElement>(0.5);
  const [shown, setShown] = useState(0);

  useEffect(() => {
    if (!inView) return;
    const duration = 900;
    const start = performance.now();
    let frame = 0;

    const tick = (now: number) => {
      const progress = Math.min(1, (now - start) / duration);
      // Ease out, so it settles rather than stopping dead.
      setShown(value * (1 - (1 - progress) ** 3));
      if (progress < 1) frame = requestAnimationFrame(tick);
    };

    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [inView, value]);

  const colour =
    tone === "refund" ? "var(--refund)" : tone === "forfeit" ? "var(--forfeit)" : "var(--text)";

  return (
    <div ref={ref} style={{ display: "grid", gap: 6 }}>
      <div
        className="mono"
        style={{
          fontSize: "clamp(2.1rem, 5.5vw, 3.6rem)",
          lineHeight: 1,
          letterSpacing: "-0.03em",
          color: colour,
          fontWeight: 500,
        }}
      >
        {prefix}
        {shown.toFixed(decimals)}
        {suffix}
      </div>
      <div style={{ fontSize: "var(--t-sm)", fontWeight: 600 }}>{label}</div>
      {note && (
        <div style={{ fontSize: "var(--t-xs)", color: "var(--text-faint)", lineHeight: 1.5 }}>{note}</div>
      )}
    </div>
  );
}
