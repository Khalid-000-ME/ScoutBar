"use client";

import { useCallback, useEffect, useState } from "react";
import { Mark } from "@/components/Beacon";
import { ACTS, SLIDES, type Slide } from "@/components/pitch/script";
import { DIAGRAMS } from "./Diagrams";

/**
 * The pitch deck: the opening banner, the eight data slides, a close.
 *
 * → / space / click to advance, ← to go back, F for full screen,
 * H to hide the controls. The slide number is kept in the URL hash so a
 * reload lands on the same slide.
 */

type Page = { kind: "title" } | { kind: "data"; slide: Slide; n: number; name: string } | { kind: "close" };

const PAGES: Page[] = [
  { kind: "title" },
  ...SLIDES.map((slide, i) => ({ kind: "data" as const, slide, n: i + 1, name: ACTS[i]?.name ?? "" })),
  { kind: "close" },
];

export function Deck() {
  const [i, setI] = useState(0);
  const [chrome, setChrome] = useState(true);

  useEffect(() => {
    const n = Number(window.location.hash.slice(1));
    if (n >= 1 && n <= PAGES.length) setI(n - 1);
  }, []);

  const go = useCallback((to: number) => {
    const next = Math.max(0, Math.min(PAGES.length - 1, to));
    setI(next);
    history.replaceState(null, "", `#${next + 1}`);
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (["ArrowRight", "ArrowDown", " ", "PageDown", "Enter"].includes(e.key)) {
        e.preventDefault();
        go(i + 1);
      } else if (["ArrowLeft", "ArrowUp", "PageUp", "Backspace"].includes(e.key)) {
        e.preventDefault();
        go(i - 1);
      } else if (e.key === "Home") go(0);
      else if (e.key === "End") go(PAGES.length - 1);
      else if (e.key.toLowerCase() === "f") {
        if (document.fullscreenElement) void document.exitFullscreen();
        else void document.documentElement.requestFullscreen();
      } else if (e.key.toLowerCase() === "h") setChrome((c) => !c);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [i, go]);

  const page = PAGES[i]!;

  return (
    <div className="deck" onClick={() => go(i + 1)}>
      {page.kind === "title" && (
        <div className="slide slide--end" key="title">
          <Mark size={88} />
          <p className="slide__brand wordmark">Scout Bar</p>
          <p className="slide__tagline">Brand promos priced in cost-per-signup.</p>
          <p className="slide__s">The agent negotiates. You approve the payment in USDC.</p>
        </div>
      )}

      {page.kind === "data" && <DataSlide key={page.n} page={page} />}

      {page.kind === "close" && (
        <div className="slide slide--end" key="close">
          <Mark size={64} />
          <p className="slide__tagline" style={{ marginTop: 18 }}>Pay for customers, not followers.</p>
          <p className="slide__s">Live on Hedera testnet. Every deal settles in USDC, from escrow, on a verified post.</p>
          <p className="deck__wm wordmark">Scout Bar</p>
        </div>
      )}

      {chrome && (
        <div className="deck__ui" onClick={(e) => e.stopPropagation()}>
          <button type="button" className="icon-btn" onClick={() => go(i - 1)} aria-label="Previous" disabled={i === 0}>
            ←
          </button>
          <span className="mono">
            {String(i + 1).padStart(2, "0")} / {String(PAGES.length).padStart(2, "0")}
          </span>
          <button type="button" className="icon-btn" onClick={() => go(i + 1)} aria-label="Next" disabled={i === PAGES.length - 1}>
            →
          </button>
          <span className="deck__keys mono">← → · F full screen · H hide</span>
        </div>
      )}
    </div>
  );
}

function DataSlide({ page }: { page: { slide: Slide; n: number; name: string } }) {
  const { slide } = page;
  const Diagram = DIAGRAMS[page.n - 1];
  if (Diagram) {
    return (
      <div className="slide">
        <span className="slide__n">
          {String(page.n).padStart(2, "0")} / {page.name}
        </span>
        <div className="slide__body">
          <h2 className="slide__t">{slide.title}</h2>
          <Diagram />
          {slide.note && <p className="slide__s">{slide.note}</p>}
        </div>
      </div>
    );
  }
  return (
    <div className="slide">
      <span className="slide__n">
        {String(page.n).padStart(2, "0")} / {page.name}
      </span>
      <div className="slide__body">
        <h2 className="slide__t">{slide.title}</h2>

        {slide.stats && (
          <div className="sl-stats">
            {slide.stats.map(([v, l, tone]) => (
              <div key={l} className={tone ? `is-${tone}` : ""}>
                <b>{v}</b>
                <span>{l}</span>
              </div>
            ))}
          </div>
        )}

        {slide.flow && (
          <div className="sl-flow">
            {slide.flow.map(([v, l], k) => (
              <div key={l} className="sl-flow__i">
                {k > 0 && <span className="sl-flow__arrow">→</span>}
                <div className="sl-flow__card">
                  <b>{v}</b>
                  <span>{l}</span>
                </div>
              </div>
            ))}
          </div>
        )}

        {slide.table && (
          <table className="sl-table">
            <thead>
              <tr>
                {slide.table.head.map((h) => (
                  <th key={h}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {slide.table.rows.map((r) => (
                <tr key={r.cells[0]} className={r.tone ? `is-${r.tone}` : ""}>
                  {r.cells.map((c, k) => (
                    <td key={k}>{c}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        )}

        {slide.formula && <p className="sl-formula">{slide.formula}</p>}
        {slide.note && <p className="slide__s">{slide.note}</p>}
      </div>
    </div>
  );
}
