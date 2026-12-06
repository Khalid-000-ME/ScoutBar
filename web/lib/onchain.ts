import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

/**
 * What is actually deployed, read from the deploy artefacts.
 *
 * Deliberately not a list anybody can edit. `deployments/<chainId>.json` is
 * written by `contracts/script/record.mjs` from Foundry's own broadcast file,
 * which contains the transactions that were really sent. A claim on this site
 * that something is live is therefore downstream of a transaction hash, and
 * the page that says nothing is deployed says it because the directory is
 * empty rather than because somebody remembered to write that sentence.
 *
 * This complements `deployments.ts`, which reads the same facts from
 * NEXT_PUBLIC_* environment variables for the landing page's proof table. The
 * environment is how a deployed site is told; this is how the repository
 * knows. Where both exist they must agree, and the environment wins, because
 * a site can be pointed at a contract it did not deploy.
 */

export interface Deployed {
  superseded?: boolean;
  note?: string;
  chainId: number;
  network: string;
  explorer: string | null;
  deployedAt: string;
  block: number | null;
  contracts: Record<string, { address: string; txHash: string | null }>;
}

/** An address from one of these proves the lifecycle runs. It is not a deployment. */
const LOCAL = new Set([31337, 1337]);

function all(): Deployed[] {
  const dir = join(process.cwd(), "..", "deployments");
  try {
    return readdirSync(dir)
      // `.proof.json` files describe a deal, not a deployment.
      // Only `<chainId>.json` is a deployment; integration records sit beside it under other names.
      .filter((f) => /^\d+\.json$/.test(f))
      .map((f) => JSON.parse(readFileSync(join(dir, f), "utf8")) as Deployed);
  } catch {
    return [];
  }
}

export interface Step {
  step: string;
  what: string;
  txHash: string;
}

export interface ProofDeal {
  name: string;
  dealKey: string;
  priceMinor: string;
  ceilingMinor: string;
  steps: Step[];
}

export interface Proof {
  superseded?: boolean;
  settledIn?: string;
  chainId: number;
  network: string;
  explorer: string | null;
  what: string;
  feeBps: number;
  roles: Record<string, string>;
  deals: ProofDeal[];
  /** The calls that have to fail. A separation nobody crossed is one nobody has seen. */
  mustRevert: { caller: string; call: string; revertedWith: string; what: string }[];
  balancesAfter: Record<string, string>;
  note?: string;
}

/**
 * A deal that actually ran, on the deployed contracts.
 *
 * A deployed address proves a contract exists. It does not prove that money
 * moves the way the contract claims, and that is the only claim worth making
 * here, so the proof is a list of transaction hashes a judge can open.
 */
export function proofs(): Proof[] {
  const dir = join(process.cwd(), "..", "deployments");
  try {
    return readdirSync(dir)
      .filter((f) => f.endsWith(".proof.json"))
      .map((f) => JSON.parse(readFileSync(join(dir, f), "utf8")) as Proof)
      .sort((a, b) => a.chainId - b.chainId);
  } catch {
    return [];
  }
}

export function deployments(): Deployed[] {
  return all()
    .filter((d) => !LOCAL.has(d.chainId))
    .sort((a, b) => a.chainId - b.chainId);
}

export function localRuns(): Deployed[] {
  return all().filter((d) => LOCAL.has(d.chainId));
}

export function explorerAddress(d: Deployed, address: string): string | null {
  if (!d.explorer) return null;
  // HashScan files contracts under /contract; the Etherscan family uses /address.
  return d.explorer.includes("hashscan.io")
    ? `${d.explorer}/contract/${address}`
    : `${d.explorer}/address/${address}`;
}

export function explorerTx(d: Deployed, hash: string): string | null {
  if (!d.explorer) return null;
  return d.explorer.includes("hashscan.io") ? `${d.explorer}/transaction/${hash}` : `${d.explorer}/tx/${hash}`;
}

/** The integrations beyond the escrow, each read from the record its setup script wrote. */
export function integrations() {
  const dir = join(process.cwd(), "..", "deployments");
  const read = (f: string) => {
    try {
      return JSON.parse(readFileSync(join(dir, f), "utf8"));
    } catch {
      return null;
    }
  };
  return {
    hcs: read("296.hcs.json") as { topics: Record<string, { topicId: string }> } | null,
    ens: read("sepolia.ens.json") as { name: string; resolver: string; txs: Record<string, string> } | null,
    blox: read("sepolia.bloxchain.json") as { account: string; proof?: { businessSignedApproval?: { tx: string } } } | null,
    agentDeal: read("296.agent-deal.json") as { creator: string; post: string; steps: Record<string, string> } | null,
  };
}
