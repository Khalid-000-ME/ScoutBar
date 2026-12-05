"use client";

import { useEffect, useState } from "react";
import { useInView } from "./Reveal";

/**
 * The Floor: forty negotiations at once.
 *
 * This is the screen that makes people say "it's doing forty of these?", so it
 * is on the landing page rather than only behind a login. The rows arrive on a
 * timer while it is in view, which is also how the real screen behaves - the
 * negotiations are genuinely concurrent and genuinely resolve at different
 * times.
 *
 * Two things it has to communicate, and the second one is the harder sell:
 *
 *   - the scale, which is the reason a business would use this at all; and
 *   - that a good number of them end in nothing. A negotiator that never loses
 *     is not negotiating, and a screen that showed forty agreements would be
 *     the least believable thing on the site.
 *
 * Creators are identified by the first bytes of their handle hash, exactly as
 * they are everywhere else in this system. The plaintext handle is in the local
 * database and goes no further.
 */

type Outcome = "agreed" | "over_ceiling" | "refused" | "open";

const LINES: { hash: string; ask: string; outcome: Outcome; tell: string }[] = [
  { hash: "a41f09c2", ask: "asked $150, settled $68", outcome: "agreed", tell: "4 turns" },
  { hash: "7b3e51a0", ask: "asked $95, firm", outcome: "over_ceiling", tell: "walked away" },
  { hash: "19dd4e8b", ask: "asked $55, settled $55", outcome: "agreed", tell: "2 turns" },
  { hash: "c80a7f13", ask: "not interested", outcome: "refused", tell: "never contacted again" },
  { hash: "5e62b904", ask: "asked $200", outcome: "over_ceiling", tell: "walked away" },
  { hash: "f03c18da", ask: "asked $80, settled $71", outcome: "agreed", tell: "6 turns, at the cap" },
  { hash: "2a9704ef", ask: "countered $62", outcome: "open", tell: "turn 3 of 6" },
];

const LABEL: Record<Outcome, string> = {
  agreed: "agreed",
  over_ceiling: "over ceiling",
  refused: "refused",
  open: "open",
};

export function PainInbox() {
  const [ref, inView] = useInView<HTMLDivElement>(0.35);
  const [count, setCount] = useState(0);

  useEffect(() => {
    if (!inView) {
      setCount(0);
      return;
    }
    if (count >= LINES.length) return;
    const timer = setTimeout(() => setCount((value) => value + 1), count === 0 ? 220 : 520);
    return () => clearTimeout(timer);
  }, [inView, count]);

  const shown = LINES.slice(0, count);
  const agreed = shown.filter((l) => l.outcome === "agreed").length;

  return (
    <div ref={ref} className="inbox">
      {/* The header, so it reads as one campaign rather than a list of events. */}
      <div className="inbox__head">
        <div className="inbox__who">
          <span className="inbox__name">Tinybase, December</span>
          <span className="inbox__members mono">40 negotiations, ceiling $73.60</span>
        </div>
        <span className="inbox__count mono" aria-live="polite">
          {agreed} agreed of {count}
        </span>
      </div>

      {/*
        Records, not chat bubbles. A bubble says "this is a screenshot of a
        messaging app", which invites the reader to check whether it is a real
        one; a ruled record list says "this is what the agent did", which is the
        only claim being made.
      */}
      <ul className="inbox__list">
        {shown.map((line, index) => (
          <li key={line.hash} className="inbox__row" style={{ animationDelay: `${index * 0.03}s` }}>
            <span className="inbox__from mono">{line.hash}…</span>
            <p className="inbox__text">{line.ask}</p>
            <span
              className="inbox__tell mono"
              style={{
                color:
                  line.outcome === "agreed"
                    ? "var(--refund)"
                    : line.outcome === "open"
                      ? "var(--accent)"
                      : "var(--forfeit)",
              }}
            >
              {LABEL[line.outcome]} · {line.tell}
            </span>
          </li>
        ))}
      </ul>

      <p className="inbox__foot mono">
        Three of these ended in nothing. The walk-away is the product, not a failure of it.
      </p>
    </div>
  );
}

/**
 * A number that counts up when it comes into view.
 *
 * Only used for values that are actually true - what a campaign costs to run,
 * the commission rate, what one deal nets - so the emphasis is earned.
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
