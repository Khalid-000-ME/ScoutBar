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
  const escrow = env("NEXT_PUBLIC_ESCROW_ADDRESS");
  const escrowMainnet = env("NEXT_PUBLIC_ESCROW_ADDRESS_MAINNET");
  const registry = env("NEXT_PUBLIC_SETTLEMENT_REGISTRY");
  const treasury = env("NEXT_PUBLIC_BLOXCHAIN_ACCOUNT");
  const verdicts = env("NEXT_PUBLIC_HCS_VERDICTS_TOPIC");
  const ledger = env("NEXT_PUBLIC_HCS_LEDGER_TOPIC");
  const group = env("NEXT_PUBLIC_DEMO_GROUP_URL");
  const ensName = env("NEXT_PUBLIC_DEMO_ENS_NAME");

  return [
    {
      label: "PailEscrow",
      what: "Holds every deposit. Refunds, forfeits and the permissionless expiry.",
      value: escrow,
      href: escrow ? addressUrl(hederaChainId, escrow) : null,
      kind: "address",
    },
    {
      label: "PailEscrow, mainnet",
      what: "One real-value deposit and forfeit, in real USDC.",
      value: escrowMainnet,
      href: escrowMainnet ? addressUrl(CHAIN.hederaMainnet, escrowMainnet) : null,
      kind: "address",
    },
    {
      label: "PailSettlementRegistry",
      what: "Records which verdicts the governed Account authorised.",
      value: registry,
      href: registry ? addressUrl(CHAIN.sepolia, registry) : null,
      kind: "address",
    },
    {
      label: "Group treasury",
      what: "Bloxchain governed Account. Earns the forfeits, cannot spend them alone.",
      value: treasury,
      href: treasury ? addressUrl(CHAIN.sepolia, treasury) : null,
      kind: "address",
    },
    {
      label: "Verdict log",
      what: "Every judgment, including the ones where the agent declined.",
      value: verdicts,
      href: verdicts ? topicUrl(hederaChainId, verdicts) : null,
      kind: "topic",
    },
    {
      label: "Revenue and cost ledger",
      what: "What the agent earned, and what its own inference cost.",
      value: ledger,
      href: ledger ? topicUrl(hederaChainId, ledger) : null,
      kind: "topic",
    },
    {
      label: "The demo group",
      what: "Open. Join it and find out what an agent made of your first message.",
      value: group,
      href: group,
      kind: "url",
    },
    {
      label: "Published as",
      what: "Resolve the name and you have the price, the rules and the escrow.",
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
