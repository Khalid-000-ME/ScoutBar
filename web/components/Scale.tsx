"use client";

import { useInView } from "./Reveal";
import { useEffect, useRef, useState } from "react";

/**
 * The three numbers of one deal, counted up.
 *
 * Deliberately not industry statistics. The honest version of this section
 * would need a citable figure for what small-creator promo posts actually cost
 * and what they actually convert at, and that figure does not exist in public -
 * which is the gap the whole product is built in. Quoting a market-size number
 * instead would be decoration standing in for evidence, and the fastest way to
 * lose a room is to have one person in it recognise a statistic nobody can
 * source.
 *
 * So these are our own arithmetic, on one real candidate, with the working
 * printed underneath each one. Every figure here is reproducible from the two
 * numbers in the brief - and that is the claim, not a borrowed statistic.
 */

interface Figure {
  value: number;
  prefix?: string;
  suffix?: string;
  decimals?: number;
  headline: string;
  note: string;
  working: string;
}

const FIGURES: Figure[] = [
  {
    value: 210,
    headline: "people this post reaches who might buy",
    note: "Six thousand followers, 5% observed reach, and a judgement that 70% of that reach is in the market for this product. Not 6,000, and not 300.",
    working: "6,000 followers x 5% reach x 70% fit",
  },
  {
    value: 73.6,
    prefix: "$",
    decimals: 2,
    headline: "the most this deal can be worth",
    note: "Twenty-three projected signups at $8 each is $184 of value. Keeping the business's 60% target margin leaves $73.60. One cent above it and the contract refuses the approval.",
    working: "210 x 11% x $8 x (1 − 60%)",
  },
  {
    value: 2.96,
    prefix: "$",
    decimals: 2,
    headline: "cost per signup, at the settled price",
    note: "Negotiated to $68 against a $150 rate card. This is the only number on the page a business already knows how to act on, which is why it is the one Scout Bar leads with.",
    working: "$68 ÷ 23 projected signups",
  },
];

function Counter({ figure }: { figure: Figure }) {
  const [ref, inView] = useInView<HTMLDivElement>();
  const [shown, setShown] = useState(0);
  const started = useRef(false);

  useEffect(() => {
    if (!inView || started.current) return;
    started.current = true;

    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setShown(figure.value);
      return;
    }

    const duration = 1100;
    const start = performance.now();
    let raf = 0;
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / duration);
      setShown(figure.value * (1 - Math.pow(1 - t, 3)));
      if (t < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [inView, figure.value]);

  const text = shown.toLocaleString("en-US", {
    minimumFractionDigits: figure.decimals ?? 0,
    maximumFractionDigits: figure.decimals ?? 0,
  });

  return (
    // A column, so the working sits on the baseline of every card whatever the
    // note above it runs to. Three sums at three different heights reads as
    // three unrelated claims.
    <div ref={ref} style={{ display: "flex", flexDirection: "column", height: "100%" }}>
      <div
        className="mono"
        style={{
          fontSize: "clamp(2.25rem, 5.5vw, 3.75rem)",
          lineHeight: 1,
          letterSpacing: "-0.03em",
          marginBottom: "var(--s-3)",
        }}
      >
        {figure.prefix}
        {text}
        {figure.suffix}
      </div>
      <div style={{ fontSize: "var(--t-md)", fontWeight: 600, marginBottom: "var(--s-2)" }}>
        {figure.headline}
      </div>
      <p
        style={{
          fontSize: "var(--t-xs)",
          color: "var(--text-faint)",
          lineHeight: 1.6,
          flex: 1,
        }}
      >
        {figure.note}
      </p>
      <span
        className="mono"
        style={{
          display: "inline-block",
          marginTop: "var(--s-3)",
          fontSize: "0.625rem",
          color: "var(--text-faint)",
          borderTop: "1px solid var(--line)",
          paddingTop: "var(--s-2)",
        }}
      >
        {figure.working}
      </span>
    </div>
  );
}

export function Scale() {
  return (
    <div className="grid grid--3" style={{ gap: "var(--s-6)", alignItems: "stretch" }}>
      {FIGURES.map((figure) => (
        <Counter key={figure.headline} figure={figure} />
      ))}
    </div>
  );
}
