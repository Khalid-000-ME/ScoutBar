"use client";

import { useState } from "react";
import type { FundingMode } from "@/lib/demo";

/** Two positions and a cap. No setting here can raise a ceiling. */
export function Funding({ mode: initial, capUsd }: { mode: FundingMode; capUsd: number }) {
  const [mode, setMode] = useState<FundingMode>(initial);
  const [cap, setCap] = useState(String(capUsd));

  return (
    <div style={{ marginTop: "var(--s-3)", maxWidth: "26rem" }}>
      <div className="seg" style={{ padding: 0 }}>
        <button type="button" aria-pressed={mode === "review_each"} onClick={() => setMode("review_each")}>
          Review each
        </button>
        <button type="button" aria-pressed={mode === "auto_under_cap"} onClick={() => setMode("auto_under_cap")}>
          Auto under cap
        </button>
      </div>
      {mode === "auto_under_cap" && (
        <div className="cap-row" style={{ padding: "var(--s-3) 0 0" }}>
          <label htmlFor="cap">cap $</label>
          <input id="cap" inputMode="decimal" value={cap} onChange={(e) => setCap(e.target.value.replace(/[^\d.]/g, ""))} />
        </div>
      )}
    </div>
  );
}
