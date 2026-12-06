"use client";

import { useCallback, useEffect, useState } from "react";
import { Mark } from "@/components/Beacon";
import { DIAGRAMS } from "./Diagrams";

/**
 * The pitch deck: the opening banner, six slides, a close.
 *
 * No example figures. Each slide shows a mechanism, and the only numbers are
 * ones a judge can check in the code or on chain.
 *
 * → / space / click to advance, ← to go back, F for full screen,
 * H to hide the controls. The slide number is kept in the URL hash so a
 * reload lands on the same slide.
 */

interface Slide {
  title: string;
  Diagram: () => React.ReactElement;
  note?: string;
}

const SLIDES: Slide[] = [
  {
    title: "Brands pay for followers, not customers",
    Diagram: DIAGRAMS.Problem,
    note: "A sponsored post is priced on audience size and paid up front. Nobody prices what it actually brings back.",
  },
  {
    title: "How Scout Bar works",
    Diagram: DIAGRAMS.Flow,
    note: "You write one brief. Agents do the finding and haggling; you sign; the chain holds the money until the post exists.",
  },
  {
    title: "Start from what a customer is worth",
    Diagram: DIAGRAMS.Ceiling,
    note: "The business states one number. Every creator then gets a ceiling the agent can never be talked above.",
  },
  {
    title: "A team of agents, run by a lead",
    Diagram: DIAGRAMS.Agents,
    note: "Models judge fit and write messages. Every price comes from rules in code.",
  },
  {
    title: "USDC escrow on Hedera, released on delivery",
    Diagram: DIAGRAMS.Escrow,
    note: "The creator is paid only after the post is delivered. Settlement is permissionless.",
  },
  {
    title: "The contract enforces the rules",
    Diagram: DIAGRAMS.Guards,
    note: "Each refusal was run against the deployed contract on Hedera testnet.",
  },
  {
    title: "Paid only when a post runs",
    Diagram: DIAGRAMS.Model,
  },
];

type Page = { kind: "title" } | { kind: "data"; slide: Slide } | { kind: "close" };

const PAGES: Page[] = [{ kind: "title" }, ...SLIDES.map((slide) => ({ kind: "data" as const, slide })), { kind: "close" }];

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

      {page.kind === "data" && (
        <div className="slide" key={i}>
          <div className="slide__body">
            <h2 className="slide__t">{page.slide.title}</h2>
            <page.slide.Diagram />
            {page.slide.note && <p className="slide__s">{page.slide.note}</p>}
          </div>
        </div>
      )}

      {page.kind === "close" && (
        <div className="slide slide--end" key="close">
          <Mark size={64} />
          <p className="slide__tagline" style={{ marginTop: 18 }}>Pay for customers, not followers.</p>
          <p className="slide__s">Live on Hedera testnet. Every deal settles in USDC, from escrow, on a delivered post.</p>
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
