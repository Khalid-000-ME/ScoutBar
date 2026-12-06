"use client";

import { useEffect, useState } from "react";

/**
 * The idea in twelve seconds, looping under the hero.
 *
 * Five stations on one track. A stage lights each in turn: the brief sets a
 * value, creators are priced by fit (the big account loses), a limit is
 * fixed, USDC is approved into escrow, and a verified post releases it.
 */

const STAGES = ["Brief", "Find", "Price", "Escrow", "Release"];
const STEP_MS = 2200;

export function FlowDemo() {
  const [s, setS] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setS((v) => (v + 1) % (STAGES.length + 1)), STEP_MS);
    return () => clearInterval(id);
  }, []);
  const on = (i: number) => (s >= i ? " is-on" : "") + (s === i ? " is-now" : "");

  return (
    <div className="flow" aria-label="How Scout Bar works">
      <div className="flow__track">
        <div className="flow__fill" style={{ width: `${(Math.min(s, STAGES.length - 1) / (STAGES.length - 1)) * 100}%` }} />
        <div className="flow__coin" style={{ left: `${(Math.min(s, STAGES.length - 1) / (STAGES.length - 1)) * 100}%` }}>$</div>
      </div>

      <div className="flow__row">
        {/* 1. brief */}
        <div className={`flow__st${on(0)}`}>
          <div className="fd-brief">
            <span className="fd-k">1 signup is worth</span>
            <span className="fd-big">$</span>
            <span className="fd-k">you keep a share</span>
          </div>
          <span className="flow__lbl">Brief</span>
        </div>

        {/* 2. find */}
        <div className={`flow__st${on(1)}`}>
          <div className="fd-people">
            {[
              ["broad", false],
              ["niche", true],
              ["niche", true],
            ].map(([n, fit], i) => (
              <div key={i} className={`fd-p${fit ? " is-fit" : " is-out"}`}>
                <span className="fd-av" />
                <span className="fd-n">{n}</span>
                <span className="fd-mark">{fit ? "✓" : "✕"}</span>
              </div>
            ))}
          </div>
          <span className="flow__lbl">Find by fit</span>
        </div>

        {/* 3. price */}
        <div className={`flow__st${on(2)}`}>
          <div className="fd-gauge">
            <div className="fd-bar"><span style={{ height: s >= 2 ? "78%" : "0%" }} /></div>
            <div className="fd-ceil" />
            <span className="fd-k">ceiling</span>
            <span className="fd-q">quote under it</span>
          </div>
          <span className="flow__lbl">Negotiate under a limit</span>
        </div>

        {/* 4. escrow */}
        <div className={`flow__st${on(3)}`}>
          <div className="fd-vault">
            <div className={`fd-lock${s >= 3 && s < 4 ? " is-shut" : ""}`} />
            <span className="fd-k">{s >= 3 ? "price + 15% held" : "awaiting approval"}</span>
            <span className={`fd-btn${s >= 3 ? " is-pressed" : ""}`}>{s >= 3 ? "Approved" : "Approve"}</span>
          </div>
          <span className="flow__lbl">You approve, USDC escrowed</span>
        </div>

        {/* 5. release */}
        <div className={`flow__st${on(4)}`}>
          <div className="fd-split">
            <div className="fd-post">post verified ✓</div>
            <div className="fd-pay"><span>Creator</span><b>price</b></div>
            <div className="fd-pay fd-pay--fee"><span>Scout Bar</span><b>15%</b></div>
          </div>
          <span className="flow__lbl">Released on the post</span>
        </div>
      </div>
    </div>
  );
}
