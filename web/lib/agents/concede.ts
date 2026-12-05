/**
 * The negotiator's rules, ported unchanged from agent/src/negotiate/concede.ts.
 *
 * Pure: no clock, no randomness, no network. The language model writes the
 * words of each message; these functions decide every number in it.
 */

export const MAX_TURNS = 6;
export const CONCESSION_BPS = 4_000n;
const BPS = 10_000n;

export type Reply =
  | { kind: "accept" }
  | { kind: "counter"; priceMinor: bigint }
  | { kind: "refuse" }
  | { kind: "silence" };

export type Outcome = "agreed" | "over_ceiling" | "refused" | "no_reply";

export type Move =
  | { kind: "open"; priceMinor: bigint }
  | { kind: "counter"; priceMinor: bigint }
  | { kind: "accept"; priceMinor: bigint }
  | { kind: "walk_away"; outcome: "over_ceiling" | "no_reply" }
  | { kind: "stop"; outcome: "refused" };

export interface NegotiationState {
  openedAtMinor: bigint;
  ceilingMinor: bigint;
  offers: bigint[];
  turns: number;
  outcome: Outcome | null;
}

export function begin(openedAtMinor: bigint, ceilingMinor: bigint): NegotiationState {
  if (openedAtMinor > ceilingMinor) throw new Error("Cannot open above the ceiling.");
  return { openedAtMinor, ceilingMinor, offers: [], turns: 0, outcome: null };
}

export function concede(standing: bigint, ask: bigint, ceiling: bigint): bigint {
  const target = ask < ceiling ? ask : ceiling;
  if (target <= standing) return standing;
  const step = ((target - standing) * CONCESSION_BPS) / BPS;
  const n = standing + (step > 0n ? step : 1n);
  return n > ceiling ? ceiling : n;
}

export function next(state: NegotiationState, reply: Reply | null): Move {
  if (state.outcome !== null) throw new Error(`already ${state.outcome}`);
  if (state.offers.length === 0) return { kind: "open", priceMinor: state.openedAtMinor };
  if (reply === null) throw new Error("Expected a reply, or an explicit silence.");
  if (reply.kind === "refuse") return { kind: "stop", outcome: "refused" };
  if (reply.kind === "silence") return { kind: "walk_away", outcome: "no_reply" };
  const standing = state.offers[state.offers.length - 1] as bigint;
  if (reply.kind === "accept") return { kind: "accept", priceMinor: standing };
  const ask = reply.priceMinor;
  if (ask <= standing) return { kind: "accept", priceMinor: ask };
  if (ask <= state.ceilingMinor) {
    if (state.turns >= MAX_TURNS - 1) return { kind: "accept", priceMinor: ask };
    const counter = concede(standing, ask, state.ceilingMinor);
    if (counter >= ask) return { kind: "accept", priceMinor: ask };
    return { kind: "counter", priceMinor: counter };
  }
  if (state.turns >= MAX_TURNS - 1 || standing >= state.ceilingMinor) {
    return { kind: "walk_away", outcome: "over_ceiling" };
  }
  return { kind: "counter", priceMinor: concede(standing, ask, state.ceilingMinor) };
}

export function apply(state: NegotiationState, move: Move): NegotiationState {
  switch (move.kind) {
    case "open":
    case "counter":
      return { ...state, offers: [...state.offers, move.priceMinor], turns: state.turns + 1 };
    case "accept":
      if (move.priceMinor > state.ceilingMinor) throw new Error("Refusing to settle above the ceiling.");
      return { ...state, offers: [...state.offers, move.priceMinor], turns: state.turns + 1, outcome: "agreed" };
    case "walk_away":
    case "stop":
      return { ...state, turns: state.turns + 1, outcome: move.outcome };
  }
}
