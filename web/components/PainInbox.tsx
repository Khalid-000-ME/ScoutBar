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
    <div ref={ref} className="inbox">
      {/* The header, so it is immediately legible as a group rather than a list. */}
      <div className="inbox__head">
        <div className="inbox__who">
          <span className="inbox__name">Any crypto group</span>
          <span className="inbox__members mono">4,812 members</span>
        </div>
        <span className="inbox__count mono" aria-live="polite">
          {count} new from strangers
        </span>
      </div>

      {/*
        Records, not bubbles. A chat bubble says "this is a screenshot of
        Telegram", which invites the reader to check whether it is a real one;
        a ruled record list says "this is the shape of the problem", which is
        the only claim being made. Every line is a kind of message anyone who
        runs a crypto group will recognise, and the counter counts what it is
        showing - nothing here is presented as research.
      */}
      <ul className="inbox__list">
        {shown.map((message, index) => (
          <li
            key={message.from}
            className="inbox__row"
            style={{ animationDelay: `${index * 0.03}s` }}
          >
            <span className="inbox__from mono">@{message.from}</span>
            <p className="inbox__text">{message.text}</p>
            <span className="inbox__tell mono">{message.tell}</span>
          </li>
        ))}
      </ul>

      <p className="inbox__foot mono">
        Every one of these is typed by a human, or by something that types like one.
      </p>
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
