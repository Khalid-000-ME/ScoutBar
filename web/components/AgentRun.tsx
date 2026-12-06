"use client";

import { useCallback, useEffect, useState } from "react";
import { SlateDeal, type SlateRow } from "@/components/SlateDeal";
import { AGENTS, type AgentEvent, type AgentId } from "@/lib/agents/types";

/**
 * One agent run, as a few collapsible strips.
 *
 * Each strip is one agent: a spinner while it works, a tick when it is done,
 * and a one-line summary. The full log is one click away, not on the screen.
 */

type Stage = "lead" | "scout" | "pricer" | "negotiator" | "closer";
const STAGES: Stage[] = ["lead", "scout", "pricer", "negotiator", "closer"];

/** The simulated creator's lines belong to the negotiation strip. */
const stageOf = (a: AgentId): Stage => (a === "creator" ? "negotiator" : a);

function summary(stage: Stage, events: AgentEvent[], running: boolean): string {
  const results = events.filter((e) => e.kind === "result");
  if (events.length === 0) return "waiting";
  switch (stage) {
    case "lead": {
      const calls = events.filter((e) => e.kind === "call").map((e) => e.text.replace("→ ", ""));
      return calls.length ? `called ${calls.join(" → ")}` : "planning";
    }
    case "scout": {
      const scored = results.length;
      const err = events.filter((e) => e.kind === "error").length;
      return `${scored} creators scored${err ? `, ${err} skipped` : ""}`;
    }
    case "pricer":
      return `${results.length} ceilings set`;
    case "negotiator": {
      const done = results.length;
      const agreed = results.filter((e) => e.text.startsWith("agreed")).length;
      const open = new Set(events.filter((e) => e.handle).map((e) => e.handle)).size;
      return running && done < open
        ? `${open - done} of ${open} negotiating`
        : `${agreed} agreed, ${done - agreed} closed`;
    }
    case "closer": {
      const d = events.find((e) => e.kind === "done");
      return d ? "slate ready" : "checking budget";
    }
  }
}

function Strip({ stage, events, state, label }: { stage: Stage; events: AgentEvent[]; state: "wait" | "now" | "done"; label: string }) {
  const [open, setOpen] = useState(false);
  const a = AGENTS[stage];
  return (
    <div className={`strip strip--${state}${open ? " is-open" : ""}`}>
      <button type="button" className="strip__head" onClick={() => setOpen((o) => !o)} disabled={events.length === 0} aria-expanded={open}>
        <span className="strip__icon" aria-hidden="true">
          {state === "now" ? <span className="spin" /> : state === "done" ? <Tick /> : <span className="strip__dot" />}
        </span>
        <span className="strip__name">{a.name}</span>
        {!a.model && <span className="strip__tag">rules</span>}
        <span className="strip__sum">{label}</span>
        {events.length > 0 && <span className="strip__chev" aria-hidden="true">›</span>}
      </button>
      <div className="strip__body">
        <ol className="strip__log">
          {events.map((e, i) => (
            <li key={i} className={`strip__e strip__e--${e.agent} strip__e--${e.kind}`}>
              {e.agent === "creator" && <span className="strip__who">simulated</span>}
              {e.handle && <span className="strip__handle">{e.handle}</span>}
              <span>{e.text}</span>
            </li>
          ))}
        </ol>
      </div>
    </div>
  );
}

export function AgentRun({ log, running, chatId, product }: { log: AgentEvent[]; running: boolean; chatId?: string | null; product?: string }) {
  const by = new Map<Stage, AgentEvent[]>(STAGES.map((s) => [s, []]));
  for (const e of log) by.get(stageOf(e.agent))!.push(e);

  // The stage working now is the furthest one with any events, while the run is live.
  const last = [...STAGES].reverse().find((s) => (by.get(s) ?? []).length > 0);
  const done = log.find((e) => e.kind === "done");
  const error = log.find((e) => e.kind === "error" && e.agent === "lead");

  return (
    <div className="run-card">
      <div className="run-card__strips">
        {STAGES.map((s) => {
          const ev = by.get(s)!;
          const state = ev.length === 0 ? "wait" : running && s === last ? "now" : s === "lead" && running ? "now" : "done";
          return <Strip key={s} stage={s} events={ev} state={state} label={summary(s, ev, running)} />;
        })}
      </div>
      {done && <p className="run-card__done">{done.text}</p>}
      {done && chatId && <Slate done={done} chatId={chatId} product={product ?? ""} />}
      {error && <p className="run-card__err">{error.text}</p>}
      <p className="run-card__note">
        {(() => {
          const src = (done?.data as { source?: string } | undefined)?.source;
          return src === "bluesky"
            ? "Creators found on Bluesky. Their replies come from a simulated creator agent."
            : src === "mixed"
              ? "Creators from Bluesky and the sample pool. Their replies come from a simulated creator agent."
              : "Creators from the sample pool. Their replies come from a simulated creator agent.";
        })()}{" "}
        Prices and ceilings are set by rules, never by a model.
      </p>
    </div>
  );
}

interface DoneData {
  deals?: (SlateRow & { outcome: string | null; inSlate?: boolean })[];
  source?: "bluesky" | "sample" | "mixed";
}

/** The deals that made the slate, each one a button away from the escrow. */
function Slate({ done, chatId, product }: { done: AgentEvent; chatId: string; product: string }) {
  const data = (done.data ?? {}) as DoneData;
  const rows = (data.deals ?? []).filter((d) => d.inSlate && d.priceMinor);
  const [bal, setBal] = useState<number | null>(null);
  const load = useCallback(() => {
    void fetch("/api/wallet")
      .then((r) => r.json() as Promise<{ usdcMinor?: string }>)
      .then((w) => setBal(w.usdcMinor ? Number(w.usdcMinor) : null))
      .catch(() => setBal(null));
  }, []);
  useEffect(load, [load]);
  if (rows.length === 0) return null;
  return (
    <div className="slate">
      <div className="slate__head">
        <span>Slate</span>
        <span className="mono">{bal === null ? "wallet …" : `wallet ${(bal / 1e6).toFixed(2)} USDC · Hedera testnet`}</span>
      </div>
      <ul className="slate__list">
        {rows.map((r) => (
          <SlateDeal key={r.handle} row={r} brief={chatId} balanceMinor={bal} onSpent={load} product={product} />
        ))}
      </ul>
      {data.source !== "bluesky" && <p className="slate__note">Includes creators from the sample pool. Payouts go to the demo creator address.</p>}
      {data.source === "bluesky" && <p className="slate__note">Real Bluesky accounts; their replies above were simulated. Payouts go to the demo creator address until a creator registers a payout wallet.</p>}
    </div>
  );
}

function Tick() {
  return (
    <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
      <path d="M3 7.4 5.8 10 11 4" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
