"use client";

import { useInView } from "./Reveal";
import { useEffect, useRef, useState } from "react";

/**
 * The large numbers, with their source attached.
 *
 * Every figure here is cited and links out, for one reason: these are the
 * numbers the pitch opens on, and the fastest way to lose a room is to have one
 * person in it recognise a statistic nobody can source. Anything that could not
 * be traced to a named report did not go on the page - which is why there is no
 * figure here for Telegram group spam specifically, or for how much of it is
 * machine-written. Those numbers would be useful and we could not find them.
 *
 * The Chainalysis estimate is reported two ways because that is how Chainalysis
 * reports it: about $17B estimated, of which at least $14B is directly traceable
 * on-chain, and the firm expects the figure to rise as more wallets are
 * identified. Quoting the estimate without the floor would be picking the
 * bigger number and hoping nobody checks.
 */

interface Figure {
  value: number;
  prefix?: string;
  suffix?: string;
  decimals?: number;
  headline: string;
  note: string;
  source: string;
  href: string;
}

const FIGURES: Figure[] = [
  {
    value: 17,
    prefix: "$",
    suffix: "B",
    headline: "lost to crypto scams in 2025",
    note: "An estimate, and a record. At least $14B of it is directly traceable on-chain, and Chainalysis expects the total to rise as more wallets are identified.",
    source: "Chainalysis, 2026 Crypto Crime Report",
    href: "https://decrypt.co/354624/ai-impersonation-drove-crypto-scam-losses-record-17-billion-2025-chainalysis",
  },
  {
    value: 1400,
    suffix: "%",
    headline: "growth in impersonation scams",
    note: "Year over year. The fake admin who messages you right after you ask a question is this number, in your inbox.",
    source: "Chainalysis, 2026 Crypto Crime Report",
    href: "https://thenextweb.com/news/crypto-impersonation-scams-1400-percent-ai-deepfake-fraud",
  },
  {
    value: 2764,
    prefix: "$",
    headline: "average scam payment",
    note: "Up from $782 the year before. The sum a single successful approach is now worth to the person making it.",
    source: "Chainalysis, 2026 Crypto Crime Report",
    href: "https://decrypt.co/354624/ai-impersonation-drove-crypto-scam-losses-record-17-billion-2025-chainalysis",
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
    // A column, so the citation sits on the baseline of every card whatever the
    // note above it runs to. Three sources at three different heights reads as
    // three different degrees of confidence.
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
      <a
        className="mono link-underline"
        href={figure.href}
        target="_blank"
        rel="noreferrer"
        style={{
          display: "inline-block",
          marginTop: "var(--s-3)",
          fontSize: "0.625rem",
          color: "var(--text-faint)",
        }}
      >
        {figure.source}
      </a>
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
