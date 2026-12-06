#!/usr/bin/env node
/**
 * Scout Bar's own ENS resolver on Sepolia (ENSv2), with its records.
 *
 *   node scripts/ens-records.mjs
 *
 * Deploys a PermissionedResolver proxy through ENS's VerifiableFactory, owned
 * by the agent, and writes the root and roster records in the same
 * initialisation. Then points scoutbar.eth at it on the ETH registry. Run after
 * scripts/ens-register.mjs. Addresses: the "Sepolia (ENSv2)" deployments table.
 */

import { readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const require = createRequire(path.join(root, "web/package.json"));
const { createPublicClient, createWalletClient, http, parseAbi, parseEventLogs, encodeFunctionData, encodeAbiParameters, keccak256, toHex, stringToHex, namehash } = require("viem");
const { privateKeyToAccount } = require("viem/accounts");
const { packetToBytes } = require("viem/ens");
const { sepolia } = require("viem/chains");

const env = Object.fromEntries(
  readFileSync(path.join(root, "web/.env.local"), "utf8")
    .split("\n")
    .filter((l) => l.includes("=") && !l.startsWith("#"))
    .map((l) => [l.slice(0, l.indexOf("=")), l.slice(l.indexOf("=") + 1)]),
);

const V2 = {
  factory: "0xda70306c98e97ece36f997a21368e53298572991",
  resolverImpl: "0x115eb53f0c60696633855f90b138178fb40b2b2c",
  ethRegistry: "0xd4ebcbbdf463c9c45784603db0ddd499bc44a8b4",
};

const out = path.join(root, "deployments/sepolia.ens.json");
const state = JSON.parse(readFileSync(out, "utf8"));
const RPC = env.ENS_RPC_URL || "https://ethereum-sepolia-rpc.publicnode.com";
const account = privateKeyToAccount(env.AGENT_PK);
const pc = createPublicClient({ chain: sepolia, transport: http(RPC) });
const wc = createWalletClient({ chain: sepolia, transport: http(RPC), account });

const NAME = "scoutbar.eth";
const dns = (n) => toHex(packetToBytes(n));
const resolverAbi = parseAbi([
  "function setText(bytes name, string key, string value)",
  "function initialize((address account, uint256 roleBitmap)[] grants, bytes[] calls)",
  "function text(bytes32 node, string key) view returns (string)",
]);
const text = (n, k, v) => encodeFunctionData({ abi: resolverAbi, functionName: "setText", args: [dns(n), k, v] });

const hcs = JSON.parse(readFileSync(path.join(root, "deployments/296.hcs.json"), "utf8")).topics;
const escrow = JSON.parse(readFileSync(path.join(root, "deployments/296.json"), "utf8")).contracts.PromoDeal.address;
const RECORDS = {
  [NAME]: {
    description: "Scout Bar: brand promos priced in cost-per-signup. The agent negotiates, you approve the payment in USDC.",
    url: "https://github.com/Khalid-000-ME/pail",
    "scout:escrow": `eip155:296:${escrow}`,
    "scout:hcs:assess": `hcs://296/${hcs.assess.topicId}`,
    "scout:hcs:deals": `hcs://296/${hcs.deals.topicId}`,
    "scout:hcs:ledger": `hcs://296/${hcs.ledger.topicId}`,
    "scout:terms": keccak256(toHex("Scout Bar terms v1: 15% fee taken at settlement; price and fee refunded if no post by the deadline")),
  },
  [`roster.${NAME}`]: {
    description: "Creator rate cards: a price band, published only after three settled deals.",
    "scout:roster:schema": JSON.stringify({
      name: "<first 7 bytes of keccak256(handle)>.roster.scoutbar.eth",
      agentKeys: ["scout:priceBand", "scout:deliveries", "scout:reachRate"],
      creatorKeys: ["scout:payout", "scout:contact"],
      minBandSamples: 3,
    }),
  },
};

const ALL_ROLES = BigInt(`0x${"1".repeat(64)}`);
const init = encodeFunctionData({
  abi: resolverAbi,
  functionName: "initialize",
  args: [
    [{ account: account.address, roleBitmap: ALL_ROLES }],
    Object.entries(RECORDS).flatMap(([n, recs]) => Object.entries(recs).map(([k, v]) => text(n, k, v))),
  ],
});
const salt = BigInt(keccak256(encodeAbiParameters([{ type: "bytes32" }, { type: "address" }, { type: "uint256" }], [keccak256(stringToHex("OwnedResolver")), account.address, 0n])));

const factoryAbi = parseAbi([
  "function deployProxy(address implementation, uint256 salt, bytes data) returns (address proxy)",
  "event ProxyDeployed(address indexed sender, address indexed proxyAddress, uint256 salt, address implementation)",
]);
const deployTx = await wc.writeContract({ address: V2.factory, abi: factoryAbi, functionName: "deployProxy", args: [V2.resolverImpl, salt, init] });
const rc = await pc.waitForTransactionReceipt({ hash: deployTx });
if (rc.status !== "success") throw new Error(`deployProxy reverted ${deployTx}`);
const resolver = parseEventLogs({ abi: factoryAbi, logs: rc.logs, eventName: "ProxyDeployed" })[0].args.proxyAddress;
console.log("resolver", resolver, deployTx);

const registryAbi = parseAbi(["function setResolver(uint256 anyId, address resolver)"]);
const setTx = await wc.writeContract({ address: V2.ethRegistry, abi: registryAbi, functionName: "setResolver", args: [BigInt(keccak256(toHex("scoutbar"))), resolver] });
const rc2 = await pc.waitForTransactionReceipt({ hash: setTx });
if (rc2.status !== "success") throw new Error(`setResolver reverted ${setTx}`);
console.log("setResolver", setTx);

const back = await pc.readContract({ address: resolver, abi: resolverAbi, functionName: "text", args: [namehash(NAME), "scout:escrow"] });
console.log("read back scout:escrow =", back);

writeFileSync(
  out,
  JSON.stringify(
    {
      chainId: 11155111,
      network: "Sepolia (ENSv2)",
      explorer: "https://sepolia.etherscan.io",
      name: NAME,
      owner: account.address,
      resolver,
      contracts: { ...V2, registrar: "0xf633e7fc17e2bbe0d0965d18ec1821dcb754a3d3" },
      records: RECORDS,
      txs: { ...state.txs, resolverDeploy: deployTx, setResolver: setTx },
    },
    null,
    2,
  ) + "\n",
);
console.log("Wrote", out);
