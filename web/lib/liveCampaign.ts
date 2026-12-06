"use client";

import type { AgentEvent } from "@/lib/agents/types";
import type { Brief } from "@/lib/brief";
import { getChat, type ChatRun } from "@/lib/chats";

/**
 * A chat campaign's own numbers, read from what the chat and its deals saved in
 * this browser: the agents' runs, each deal's on-chain steps and its delivery.
 * Nothing here is example data; every figure comes from a run or a transaction.
 */

export interface LiveDeal {
  run: string;
  runNo: number;
  brief: string;
  handle: string;
  priceMinor: string;
  ceilingMinor: string;
  signups: number;
  phase: "slate" | "escrowed" | "settled";
  hashes: Record<string, string>;
  delivery?: {
    mode: "verified" | "simulated";
    postUrl?: string;
    postText: string;
    deliverTx: string;
    settleTx: string;
    creator?: string;
    creatorBefore?: string;
    creatorAfter?: string;
  };
}

export interface LiveData {
  chatId: string;
  brief: Brief;
  runs: (ChatRun & { done?: AgentEvent; scored: number; agreed: number })[];
  deals: LiveDeal[];
  totals: {
    runs: number;
    scored: number;
    onSlate: number;
    escrowed: number;
    settled: number;
    escrowedMinor: number;
    paidMinor: number;
    feesMinor: number;
    signups: number;
  };
}

interface DoneDeal {
  handle: string;
  priceMinor: string | null;
  ceilingMinor: string;
  signups: number;
  inSlate?: boolean;
}

export function liveData(chatId: string): LiveData | null {
  const chat = getChat(chatId);
  if (!chat) return null;
  const runs = (chat.runs ?? (chat.log ? [{ id: "r1", at: chat.runAt ?? 0, log: chat.log }] : [])).map((r) => {
    const done = r.log.find((e) => e.kind === "done");
    return {
      ...r,
      done,
      scored: r.log.filter((e) => e.agent === "scout" && e.kind === "result").length,
      agreed: r.log.filter((e) => e.agent === "negotiator" && e.kind === "result" && e.text.startsWith("agreed")).length,
    };
  });

  const deals: LiveDeal[] = [];
  runs.forEach((r, i) => {
    const brief = `${chatId}-${r.id}`;
    const list = ((r.done?.data as { deals?: DoneDeal[] } | undefined)?.deals ?? []).filter((d) => d.inSlate && d.priceMinor);
    for (const d of list) {
      const saved = localStorage.getItem(`scoutbar.deal.${brief}:${d.handle}`);
      const s = saved ? (JSON.parse(saved) as { phase: string; hashes: Record<string, string>; delivery?: LiveDeal["delivery"] }) : null;
      deals.push({
        run: r.id,
        runNo: i + 1,
        brief,
        handle: d.handle,
        priceMinor: d.priceMinor!,
        ceilingMinor: d.ceilingMinor,
        signups: d.signups,
        phase: s?.phase === "settled" ? "settled" : s?.phase === "escrowed" ? "escrowed" : "slate",
        hashes: s?.hashes ?? {},
        delivery: s?.delivery,
      });
    }
  });

  const live = deals.filter((d) => d.phase !== "slate");
  const settled = deals.filter((d) => d.phase === "settled");
  const sum = (xs: LiveDeal[], f: (d: LiveDeal) => number) => xs.reduce((a, d) => a + f(d), 0);
  return {
    chatId,
    brief: chat.brief,
    runs,
    deals,
    totals: {
      runs: runs.length,
      scored: runs.reduce((a, r) => a + r.scored, 0),
      onSlate: deals.length,
      escrowed: live.length,
      settled: settled.length,
      escrowedMinor: sum(live, (d) => (Number(d.priceMinor) * 115) / 100),
      paidMinor: sum(settled, (d) => Number(d.priceMinor)),
      feesMinor: sum(settled, (d) => (Number(d.priceMinor) * 15) / 100),
      signups: sum(live, (d) => d.signups),
    },
  };
}
