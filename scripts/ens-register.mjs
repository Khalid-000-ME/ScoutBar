#!/usr/bin/env node
/**
 * Register scoutbar.eth on Sepolia (ENSv2) and publish its records, once.
 *
 *   node scripts/ens-register.mjs
 *
 * Sepolia runs ENSv2: names are registered through the v2 ETHRegistrar with a
 * commit-reveal, and the registration fee is paid in the ERC-20 ENS designates
 * for Sepolia. Records are written to PublicResolverV2 against the DNS-encoded
 * name. The roster's subnames resolve through wildcard resolution (ENSIP-10):
 * a creator's record is written for the full name under roster.scoutbar.eth.
 *
 * Addresses are the "Sepolia (ENSv2)" table on docs.ens.domains/learn/deployments.
 * The agent's key signs and pays gas. Writes deployments/sepolia.ens.json.
 */

import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const require = createRequire(path.join(root, "web/package.json"));
const { createPublicClient, createWalletClient, http, parseAbi, encodeFunctionData, keccak256, toHex, zeroAddress } = require("viem");
const { privateKeyToAccount } = require("viem/accounts");
const { packetToBytes } = require("viem/ens");
const { sepolia } = require("viem/chains");

const env = Object.fromEntries(
  readFileSync(path.join(root, "web/.env.local"), "utf8")
    .split("\n")
    .filter((l) => l.includes("=") && !l.startsWith("#"))
    .map((l) => [l.slice(0, l.indexOf("=")), l.slice(l.indexOf("=") + 1)]),
);

export const ENS_V2_SEPOLIA = {
  registrar: "0xf633e7fc17e2bbe0d0965d18ec1821dcb754a3d3",
  publicResolver: "0xdc4a563d00f5c3012b699794eb9e13a561be386f",
  feeToken: "0x240b0316df57887dbbe58b586508b19e633a14aa",
};

const out = path.join(root, "deployments/sepolia.ens.json");
const RPC = env.ENS_RPC_URL || "https://ethereum-sepolia-rpc.publicnode.com";
const account = privateKeyToAccount(env.AGENT_PK);
const pc = createPublicClient({ chain: sepolia, transport: http(RPC) });
const wc = createWalletClient({ chain: sepolia, transport: http(RPC), account });
const send = async (req) => {
  const hash = await wc.writeContract(req);
  const r = await pc.waitForTransactionReceipt({ hash });
  if (r.status !== "success") throw new Error(`${req.functionName} reverted: ${hash}`);
  return hash;
};

const LABEL = "scoutbar";
const NAME = `${LABEL}.eth`;
const DURATION = 365n * 24n * 3600n;
const dns = (n) => toHex(packetToBytes(n));

const registrarAbi = parseAbi([
  "function isAvailable(string label) view returns (bool)",
  "function getRegisterPrice(string label, uint64 duration, address paymentToken) view returns (uint256 base, uint256 premium)",
  "function makeCommitment(string label, address owner, bytes32 secret, address subregistry, address resolver, uint64 duration, bytes32 referrer) view returns (bytes32)",
  "function commit(bytes32 commitment)",
  "function register(string label, address owner, bytes32 secret, address subregistry, address resolver, uint64 duration, address paymentToken, bytes32 referrer) returns (uint256 tokenId)",
]);
const tokenAbi = parseAbi([
  "function mint(address to, uint256 amount)",
  "function approve(address spender, uint256 amount) returns (bool)",
  "function balanceOf(address) view returns (uint256)",
]);
const resolverAbi = parseAbi([
  "function setText(bytes name, string key, string value)",
  "function multicall(bytes[] calls) returns (bytes[])",
]);
const text = (n, k, v) => encodeFunctionData({ abi: resolverAbi, functionName: "setText", args: [dns(n), k, v] });

const { registrar, publicResolver, feeToken } = ENS_V2_SEPOLIA;
const state = existsSync(out) ? JSON.parse(readFileSync(out, "utf8")) : { txs: {} };

if (!state.txs.register) {
  if (!(await pc.readContract({ address: registrar, abi: registrarAbi, functionName: "isAvailable", args: [LABEL] }))) {
    throw new Error(`${NAME} is not available.`);
  }
  const [base, premium] = await pc.readContract({ address: registrar, abi: registrarAbi, functionName: "getRegisterPrice", args: [LABEL, DURATION, feeToken] });
  const fee = base + premium;
  const have = await pc.readContract({ address: feeToken, abi: tokenAbi, functionName: "balanceOf", args: [account.address] });
  if (have < fee) state.txs.feeMint = await send({ address: feeToken, abi: tokenAbi, functionName: "mint", args: [account.address, fee - have] });
  state.txs.feeApprove = await send({ address: feeToken, abi: tokenAbi, functionName: "approve", args: [registrar, fee] });

  const secret = keccak256(toHex(`scoutbar-${Date.now()}-${Math.random()}`));
  const ref = `0x${"0".repeat(64)}`;
  const commitment = await pc.readContract({
    address: registrar,
    abi: registrarAbi,
    functionName: "makeCommitment",
    args: [LABEL, account.address, secret, zeroAddress, publicResolver, DURATION, ref],
  });
  state.txs.commit = await send({ address: registrar, abi: registrarAbi, functionName: "commit", args: [commitment] });
  console.log("committed", state.txs.commit, "- waiting 75s");
  await new Promise((r) => setTimeout(r, 75_000));
  state.txs.register = await send({
    address: registrar,
    abi: registrarAbi,
    functionName: "register",
    args: [LABEL, account.address, secret, zeroAddress, publicResolver, DURATION, feeToken, ref],
  });
  console.log("registered", NAME, state.txs.register);
}

const hcs = JSON.parse(readFileSync(path.join(root, "deployments/296.hcs.json"), "utf8")).topics;
const escrow = JSON.parse(readFileSync(path.join(root, "deployments/296.json"), "utf8")).contracts.PromoDeal.address;

const ROOT_RECORDS = {
  description: "Scout Bar: brand promos priced in cost-per-signup. The agent negotiates, you approve the payment in USDC.",
  url: "https://github.com/Khalid-000-ME/pail",
  "scout:escrow": `eip155:296:${escrow}`,
  "scout:hcs:assess": `hcs://296/${hcs.assess.topicId}`,
  "scout:hcs:deals": `hcs://296/${hcs.deals.topicId}`,
  "scout:hcs:ledger": `hcs://296/${hcs.ledger.topicId}`,
  "scout:terms": keccak256(toHex("Scout Bar terms v1: 15% fee taken at settlement; price and fee refunded if no post by the deadline")),
};
const ROSTER_RECORDS = {
  description: "Creator rate cards: a price band, published only after three settled deals.",
  "scout:roster:schema": JSON.stringify({
    name: "<first 7 bytes of keccak256(handle)>.roster.scoutbar.eth",
    agentKeys: ["scout:priceBand", "scout:deliveries", "scout:reachRate"],
    creatorKeys: ["scout:payout", "scout:contact"],
    minBandSamples: 3,
  }),
};

if (!state.txs.records) {
  state.txs.records = await send({
    address: publicResolver,
    abi: resolverAbi,
    functionName: "multicall",
    args: [[
      ...Object.entries(ROOT_RECORDS).map(([k, v]) => text(NAME, k, v)),
      ...Object.entries(ROSTER_RECORDS).map(([k, v]) => text(`roster.${NAME}`, k, v)),
    ]],
  });
  console.log("records", state.txs.records);
}

writeFileSync(
  out,
  JSON.stringify(
    {
      chainId: 11155111,
      network: "Sepolia (ENSv2)",
      explorer: "https://sepolia.etherscan.io",
      name: NAME,
      owner: account.address,
      contracts: ENS_V2_SEPOLIA,
      records: { [NAME]: ROOT_RECORDS, [`roster.${NAME}`]: ROSTER_RECORDS },
      txs: state.txs,
    },
    null,
    2,
  ) + "\n",
);
console.log("Wrote", out);
