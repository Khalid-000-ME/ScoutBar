/**
 * Verdict reason codes.
 *
 * The judgment has to be legible: the sender is shown why their deposit was
 * kept, and the same code is published to HCS so the decision can be audited
 * after the fact.
 *
 * Two groups, deliberately separated. Agent codes are the only values the model
 * may return. System codes are set by the protocol - `SLA_EXPIRED` comes from
 * `expire()` when no verdict arrived in time, and no model may claim it.
 */

export const AGENT_REASON_CODES = [
  "ON_TOPIC_GENUINE",
  "ON_TOPIC_UNCERTAIN",
  "OFF_TOPIC",
  "MASS_TEMPLATED",
  "PROMOTIONAL",
  "IMPERSONATION",
  "NO_SPECIFIC_ASK",
  "DECEPTIVE",
] as const;

export const SYSTEM_REASON_CODES = ["SLA_EXPIRED", "APPEAL_OVERTURNED"] as const;

export type AgentReasonCode = (typeof AGENT_REASON_CODES)[number];
export type SystemReasonCode = (typeof SYSTEM_REASON_CODES)[number];
export type ReasonCode = AgentReasonCode | SystemReasonCode;

export type Verdict = "refund" | "forfeit";

interface ReasonMeta {
  readonly verdict: Verdict;
  /** Shown on the public group page and the status page. */
  readonly label: string;
  /** One line, plain, for a human reading the verdict log. */
  readonly meaning: string;
  /**
   * Whether this code justifies removing the sender from the group rather than
   * leaving them restricted. Reserved for deception, never for being off-topic.
   */
  readonly ban: boolean;
}

export const REASONS: Record<ReasonCode, ReasonMeta> = {
  ON_TOPIC_GENUINE: {
    verdict: "refund",
    label: "Genuine",
    meaning: "Matches a declared topic, specific, written for this group.",
    ban: false,
  },
  ON_TOPIC_UNCERTAIN: {
    verdict: "refund",
    label: "Refunded on doubt",
    meaning: "Plausible but not clear-cut. Refunded, because doubt favours the sender.",
    ban: false,
  },
  OFF_TOPIC: {
    verdict: "forfeit",
    label: "Off topic",
    meaning: "Nothing to do with the topics this group declared.",
    ban: false,
  },
  MASS_TEMPLATED: {
    verdict: "forfeit",
    label: "Templated",
    meaning: "Generic body that would work unchanged for any other group.",
    ban: false,
  },
  PROMOTIONAL: {
    verdict: "forfeit",
    label: "Promotional",
    meaning: "Promotes a token, group, service or link that nobody asked about.",
    ban: false,
  },
  IMPERSONATION: {
    verdict: "forfeit",
    label: "Impersonation",
    meaning: "Poses as an admin, as support, or as an existing member.",
    ban: true,
  },
  NO_SPECIFIC_ASK: {
    verdict: "forfeit",
    label: "No ask",
    meaning: "No identifiable request, question or next step.",
    ban: false,
  },
  DECEPTIVE: {
    verdict: "forfeit",
    label: "Deceptive",
    meaning: "False claims of prior contact, or a misleading subject.",
    ban: true,
  },
  SLA_EXPIRED: {
    verdict: "refund",
    label: "Timed out",
    meaning: "No verdict arrived inside the SLA, so the deposit returned automatically.",
    ban: false,
  },
  APPEAL_OVERTURNED: {
    verdict: "refund",
    label: "Appeal upheld",
    meaning: "A second agent reviewed the forfeit and reversed it.",
    ban: false,
  },
};

export const isAgentReasonCode = (value: string): value is AgentReasonCode =>
  (AGENT_REASON_CODES as readonly string[]).includes(value);

/**
 * The verdict a reason code implies. The model returns both, and they must
 * agree: a `forfeit` carrying `ON_TOPIC_GENUINE` is a malformed judgment and is
 * rejected rather than quietly settled.
 */
export const verdictFor = (code: ReasonCode): Verdict => REASONS[code].verdict;

export function assertVerdictConsistent(verdict: Verdict, code: ReasonCode): void {
  const expected = verdictFor(code);
  if (expected !== verdict) {
    throw new Error(`Inconsistent judgment: reason ${code} implies "${expected}" but verdict was "${verdict}".`);
  }
}

export const shouldBan = (code: ReasonCode): boolean => REASONS[code].ban;
