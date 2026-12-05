import { CHAIN, addressUrl, topicUrl, truncate } from "@scout/shared";

/**
 * Deployed addresses, read from the environment.
 *
 * Nothing here has a fallback value. An address that is not set renders as
 * "not deployed yet" rather than as a plausible-looking hex string, because a
 * judge who clicks a link to an explorer page that does not exist stops
 * believing the rest of the page - and rightly so.
 *
 * Fill these in from the deploy script's output. They are `NEXT_PUBLIC_` because
 * they are public facts about a public chain.
 */

export interface Artifact {
  label: string;
  what: string;
  value: string | null;
  href: string | null;
  kind: "address" | "topic" | "url";
}

const env = (name: string): string | null => {
  const value = process.env[name];
  return value && value.trim() !== "" ? value.trim() : null;
};

const hederaChainId = env("NEXT_PUBLIC_HEDERA_NETWORK") === "mainnet" ? CHAIN.hederaMainnet : CHAIN.hederaTestnet;

export function deployedArtifacts(): Artifact[] {
  const escrow = env("NEXT_PUBLIC_PROMODEAL_ADDRESS");
  const escrowMainnet = env("NEXT_PUBLIC_PROMODEAL_ADDRESS_MAINNET");
  const account = env("NEXT_PUBLIC_BLOXCHAIN_ACCOUNT");
  const assess = env("NEXT_PUBLIC_HCS_ASSESS_TOPIC");
  const neg = env("NEXT_PUBLIC_HCS_NEG_TOPIC");
  const deals = env("NEXT_PUBLIC_HCS_DEALS_TOPIC");
  const ledger = env("NEXT_PUBLIC_HCS_LEDGER_TOPIC");
  const ensName = env("NEXT_PUBLIC_ENS_NAME");

  return [
    {
      label: "PromoDeal",
      what: "Holds every deal from quote to settlement. Reverts on an approval above the ceiling.",
      value: escrow,
      href: escrow ? addressUrl(hederaChainId, escrow) : null,
      kind: "address",
    },
    {
      label: "PromoDeal, mainnet",
      what: "One real deal, approved and settled in real USDC.",
      value: escrowMainnet,
      href: escrowMainnet ? addressUrl(CHAIN.hederaMainnet, escrowMainnet) : null,
      kind: "address",
    },
    {
      label: "The business's Account",
      what: "Bloxchain governed Account. Approves every deal, blocks anything over the ceiling.",
      value: account,
      href: account ? addressUrl(CHAIN.sepolia, account) : null,
      kind: "address",
    },
    {
      label: "Assessment log",
      what: "Every judgement and every decline, timestamped before the campaign ran.",
      value: assess,
      href: assess ? topicUrl(hederaChainId, assess) : null,
      kind: "topic",
    },
    {
      label: "Negotiation log",
      what: "Prices named, turns taken, and which ones the agent walked away from.",
      value: neg,
      href: neg ? topicUrl(hederaChainId, neg) : null,
      kind: "topic",
    },
    {
      label: "Deal log",
      what: "Quoted, approved, escrowed, delivered, settled - each with its transaction.",
      value: deals,
      href: deals ? topicUrl(hederaChainId, deals) : null,
      kind: "topic",
    },
    {
      label: "Revenue and cost ledger",
      what: "Commission earned, and what the agent's own inference cost to earn it.",
      value: ledger,
      href: ledger ? topicUrl(hederaChainId, ledger) : null,
      kind: "topic",
    },
    {
      label: "Published as",
      what: "Resolve the name and you have the roster, the price bands and the terms.",
      value: ensName,
      href: ensName ? `https://sepolia.app.ens.domains/${ensName}` : null,
      kind: "url",
    },
  ];
}

export const displayValue = (artifact: Artifact): string => {
  if (!artifact.value) return "not deployed yet";
  if (artifact.kind === "address") return truncate(artifact.value, 10, 8);
  if (artifact.kind === "url") return artifact.value.replace(/^https?:\/\//, "");
  return artifact.value;
};
