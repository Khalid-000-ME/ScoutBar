/** One line of the agents' shared log, streamed to the chat as it happens. */

export type AgentId = "lead" | "scout" | "pricer" | "negotiator" | "creator" | "closer";

export interface AgentEvent {
  agent: AgentId;
  kind: "say" | "call" | "result" | "done" | "error";
  text: string;
  /** Which creator the line is about, when it is about one. */
  handle?: string;
  data?: unknown;
}

export type Emit = (e: AgentEvent) => void;

export const AGENTS: Record<AgentId, { name: string; role: string; model: boolean }> = {
  lead: { name: "Lead", role: "Orchestrates the run and decides which agent acts next.", model: true },
  scout: { name: "Scout", role: "Reads each creator's recent posts and scores audience fit.", model: true },
  pricer: { name: "Pricer", role: "Turns fit into a hard price ceiling. Arithmetic only, no model.", model: false },
  negotiator: { name: "Negotiator", role: "Writes each message; every number comes from fixed concession rules.", model: true },
  creator: { name: "Simulated creator", role: "Plays the creator's side so the negotiation can run end to end.", model: true },
  closer: { name: "Closer", role: "Hands agreed deals to the business. Moves no money.", model: false },
};
