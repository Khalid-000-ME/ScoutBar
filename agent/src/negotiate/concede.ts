import type { NegotiationOutcome } from "@scout/shared";

/**
 * The concession engine.
 *
 * Pure, synchronous and deterministic, with no model in it anywhere. That is the
 * design decision this file exists to make: the words of a negotiation are worth
 * generating, but the *numbers* are not. A model deciding how much to concede is
 * a model that can be talked into conceding more, and the single claim this
 * product rests on is that it cannot be.
 *
 * So the model writes the message and this function decides the figure in it.
 */

export const MAX_TURNS = 6;

/** How much of the remaining gap each concession closes. 4000 = 40%. */
export const CONCESSION_BPS = 4_000;

const BPS = 10_000n;

export type Move =
  | { kind: "open"; priceMinor: bigint }
  | { kind: "counter"; priceMinor: bigint }
  | { kind: "accept"; priceMinor: bigint }
  | { kind: "walk_away"; outcome: Extract<NegotiationOutcome, "over_ceiling" | "no_reply"> }
  | { kind: "stop"; outcome: Extract<NegotiationOutcome, "refused" | "withdrawn"> };

export interface NegotiationState {
  /** Where we opened. */
  readonly openedAtMinor: bigint;
  /** The hard stop. Nothing here ever names a figure above it. */
  readonly ceilingMinor: bigint;
  /** Every figure we have named, in order. */
  readonly offers: readonly bigint[];
  /** Turns used, counting both sides' messages. */
  readonly turns: number;
  /** Set once the negotiation is over; no further move is produced. */
  readonly outcome: NegotiationOutcome | null;
}

export function begin(openedAtMinor: bigint, ceilingMinor: bigint): NegotiationState {
  if (openedAtMinor > ceilingMinor) {
    throw new Error(
      `Cannot open at ${openedAtMinor} against a ceiling of ${ceilingMinor}. ` +
        `An opening message that names an unaffordable figure is a bid we would have to retract.`,
    );
  }
  return { openedAtMinor, ceilingMinor, offers: [], turns: 0, outcome: null };
}

export type Reply =
  | { kind: "ask"; priceMinor: bigint }
  | { kind: "accept" }
  | { kind: "refuse" }
  | { kind: "silence" };

/**
 * The next move.
 *
 * Reads only the state and the reply; no clock, no randomness, no network. A
 * negotiation is replayable from its transcript, which is what makes the
 * transcript hash worth recording.
 */
export function next(state: NegotiationState, reply: Reply | null): Move {
  if (state.outcome !== null) {
    throw new Error(`This negotiation is already ${state.outcome}; there is no next move.`);
  }

  // The opening.
  if (state.offers.length === 0) {
    if (reply !== null) {
      throw new Error("Got a reply before anything was offered.");
    }
    return { kind: "open", priceMinor: state.openedAtMinor };
  }

  if (reply === null) {
    throw new Error("Expected a reply, or an explicit silence.");
  }

  // A no ends it here and for every later brief. Nothing below this line can
  // override it, which is why it is first.
  if (reply.kind === "refuse") {
    return { kind: "stop", outcome: "refused" };
  }

  if (reply.kind === "silence") {
    return { kind: "walk_away", outcome: "no_reply" };
  }

  const standing = state.offers[state.offers.length - 1] as bigint;

  if (reply.kind === "accept") {
    return { kind: "accept", priceMinor: standing };
  }

  const ask = reply.priceMinor;

  // Never pay more than they asked. Rounding up to look generous is still
  // spending the business's money without being asked to.
  if (ask <= standing) {
    return { kind: "accept", priceMinor: ask };
  }

  if (ask <= state.ceilingMinor) {
    // Affordable. On the last turn, take it rather than squeeze: the few dollars
    // between here and a perfect close are worth less than the deal.
    if (state.turns >= MAX_TURNS - 1) {
      return { kind: "accept", priceMinor: ask };
    }
    const counter = concede(standing, ask, state.ceilingMinor);
    if (counter >= ask) return { kind: "accept", priceMinor: ask };
    return { kind: "counter", priceMinor: counter };
  }

  // Above the ceiling. We may still have room to move towards it, but we can
  // never reach their number, and we say so once we have run out of moves.
  if (state.turns >= MAX_TURNS - 1 || standing >= state.ceilingMinor) {
    return { kind: "walk_away", outcome: "over_ceiling" };
  }
  return { kind: "counter", priceMinor: concede(standing, ask, state.ceilingMinor) };
}

/**
 * One step towards them, capped at the ceiling.
 *
 * Closing a fraction of the remaining gap each time means the steps get smaller
 * and the sequence converges, rather than sprinting to the ceiling in two moves
 * and leaving nothing to trade with.
 */
export function concede(standing: bigint, ask: bigint, ceiling: bigint): bigint {
  const target = ask < ceiling ? ask : ceiling;
  if (target <= standing) return standing;
  const step = ((target - standing) * BigInt(CONCESSION_BPS)) / BPS;
  // Always move by at least one minor unit, or a tiny gap stalls forever and
  // burns the turn cap going nowhere.
  const next_ = standing + (step > 0n ? step : 1n);
  return next_ > ceiling ? ceiling : next_;
}

/** Fold a move back into the state. The caller owns the transcript; this owns the numbers. */
export function apply(state: NegotiationState, move: Move): NegotiationState {
  switch (move.kind) {
    case "open":
    case "counter":
      return { ...state, offers: [...state.offers, move.priceMinor], turns: state.turns + 1 };
    case "accept":
      if (move.priceMinor > state.ceilingMinor) {
        throw new Error(
          `Refusing to record a settlement at ${move.priceMinor} against a ceiling of ${state.ceilingMinor}.`,
        );
      }
      return {
        ...state,
        offers: [...state.offers, move.priceMinor],
        turns: state.turns + 1,
        outcome: "agreed",
      };
    case "walk_away":
    case "stop":
      return { ...state, turns: state.turns + 1, outcome: move.outcome };
  }
}

/** The settled price, or null. Reads the state rather than being tracked separately. */
export function settledMinor(state: NegotiationState): bigint | null {
  if (state.outcome !== "agreed") return null;
  return state.offers[state.offers.length - 1] ?? null;
}
