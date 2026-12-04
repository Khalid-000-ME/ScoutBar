/**
 * Configuration, read once and validated loudly.
 *
 * Nothing here has a plausible-looking default. A bot running on a placeholder
 * escrow address or an empty webhook secret is worse than a bot that refuses to
 * start, because it looks like it is working.
 */

export interface BotConfig {
  botToken: string;
  botUsername: string;
  webhookSecret: string;
  miniAppUrl: string;
  publicBaseUrl: string;
  port: number;

  databaseFile: string;
  encryptionKey: string;

  hederaNetwork: "testnet" | "mainnet";
  hederaRpcUrl: string | undefined;
  escrowAddress: `0x${string}`;
  usdcAddress: `0x${string}`;
  relayerPrivateKey: `0x${string}`;

  agentHederaId: string;
  agentHederaKey: string;
  hcsVerdictsTopic: string;
  hcsLedgerTopic: string;

  sepoliaRpcUrl: string;
  bloxchainAccount: `0x${string}`;
  settlementRegistry: `0x${string}`;
  agentEvmKey: `0x${string}`;
  forfeitReviewThresholdMinor: bigint;

  ensResolver: `0x${string}`;
  ensNode: `0x${string}`;
  judgeName: string;

  hbarUsdPrice: number;
}

class ConfigError extends Error {}

function required(name: string): string {
  const value = process.env[name];
  if (!value || value.trim() === "") {
    throw new ConfigError(`${name} is not set. See .env.example; do not substitute a placeholder.`);
  }
  return value.trim();
}

function optional(name: string): string | undefined {
  const value = process.env[name];
  return value && value.trim() !== "" ? value.trim() : undefined;
}

function address(name: string): `0x${string}` {
  const value = required(name);
  if (!/^0x[0-9a-fA-F]{40}$/.test(value)) {
    throw new ConfigError(`${name} is not a 20-byte hex address: ${value}`);
  }
  return value as `0x${string}`;
}

function privateKey(name: string): `0x${string}` {
  const value = required(name);
  if (!/^0x[0-9a-fA-F]{64}$/.test(value)) {
    throw new ConfigError(`${name} is not a 32-byte hex private key.`);
  }
  return value as `0x${string}`;
}

function hex32(name: string): `0x${string}` {
  const value = required(name);
  if (!/^0x[0-9a-fA-F]{64}$/.test(value)) throw new ConfigError(`${name} is not a 32-byte hex value.`);
  return value as `0x${string}`;
}

export function loadConfig(): BotConfig {
  const network = (optional("HEDERA_NETWORK") ?? "testnet") as "testnet" | "mainnet";
  if (network !== "testnet" && network !== "mainnet") {
    throw new ConfigError(`HEDERA_NETWORK must be "testnet" or "mainnet", got "${network}".`);
  }

  return {
    botToken: required("TELEGRAM_BOT_TOKEN"),
    botUsername: required("TELEGRAM_BOT_USERNAME"),
    // Without this, the webhook is an open endpoint anybody can post a forged
    // join or a forged message to - and a message here triggers a judgment that
    // moves money.
    webhookSecret: required("TELEGRAM_WEBHOOK_SECRET"),
    miniAppUrl: required("MINIAPP_URL"),
    publicBaseUrl: required("PUBLIC_BASE_URL"),
    port: Number(optional("PORT") ?? 8080),

    databaseFile: optional("DATABASE_FILE") ?? "data/pail.sqlite",
    encryptionKey: required("MESSAGE_ENCRYPTION_KEY"),

    hederaNetwork: network,
    hederaRpcUrl: optional("HEDERA_RPC_URL"),
    escrowAddress: address("ESCROW_ADDRESS"),
    usdcAddress: address("USDC_ADDRESS"),
    relayerPrivateKey: privateKey("SETTLEMENT_RELAYER_KEY"),

    agentHederaId: required("AGENT_HEDERA_ID"),
    agentHederaKey: required("AGENT_HEDERA_KEY"),
    hcsVerdictsTopic: required("HCS_VERDICTS_TOPIC"),
    hcsLedgerTopic: required("HCS_LEDGER_TOPIC"),

    sepoliaRpcUrl: required("SEPOLIA_RPC_URL"),
    bloxchainAccount: address("BLOXCHAIN_ACCOUNT"),
    settlementRegistry: address("SETTLEMENT_REGISTRY_ADDRESS"),
    agentEvmKey: privateKey("AGENT_EVM_KEY"),
    forfeitReviewThresholdMinor: BigInt(optional("FORFEIT_REVIEW_THRESHOLD") ?? "2000000"),

    ensResolver: address("ENS_RESOLVER_ADDRESS"),
    ensNode: hex32("ENS_NODE"),
    judgeName: optional("JUDGE_ENS_NAME") ?? "gate.demo.pail.eth",

    hbarUsdPrice: Number(optional("HBAR_USD_PRICE") ?? "0.28"),
  };
}
