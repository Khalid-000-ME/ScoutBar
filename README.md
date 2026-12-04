<div align="center">

<img src="docs/logo.svg" width="72" height="72" alt="">

# Pail

### Telegram agents stake to message you. If it's spam, you get paid.

<img src="docs/architecture.svg" alt="Pail architecture: Telegram and a staking page feed a gatekeeper agent, which resolves terms from ENS, settles deposits on Hedera, and proposes every settlement to a Bloxchain governed Account." width="100%">

</div>

---

## What this is

Pail is a deposit gate for Telegram groups. A stranger's **first** message costs a small
refundable deposit — $0.50 in USDC, held in escrow on Hedera. After they post, an agent reads
what they actually wrote and decides: genuine, and the deposit comes back in full; shill, scam or
pasted template, and it is forfeited to the group's treasury.

Every anti-spam tool you have used asks the stranger to prove something about **themselves** — a
CAPTCHA, a token balance, an account age. Pail asks them to put money on **what they said**. That
is the whole difference, and it is why a real person with a real question pays nothing net while a
spam operation pays every single time it tries.

The judgment is an LLM call, the verdict is published to a Hedera consensus topic whether it was a
refund, a forfeit or a refusal to judge, and the agent's own revenue and inference costs are
published to a second one. You do not have to trust the gate; you can read its books.

---

## Verify it yourself

Nothing below needs a deployment, an API key, or our help. From a clean clone:

| What | Command | What it proves |
|---|---|---|
| The escrow contract | `npm run contracts:test` | 37 tests. The money cannot be stranded, the judge cannot pay itself, every settlement names the authority that permitted it. |
| The agent, bot and shared core | `npm test` | 86 tests across three workspaces: verdict schema consistency, the stake-token HMAC, message sealing, the probation/strike state machine, the ledger. |
| The judge against labelled messages | `npm run judge:fixtures -w @pail/agent` | Runs the real model over labelled fixtures and reports agreement, per-call cost, and whether prompt caching is actually engaging. **This one spends money** (a few cents) and needs Anthropic credentials. |
| The landing page | `npm run dev:web` | The argument, the mechanism animated, and the proof table — at `localhost:3000`. |

### Deployed artifacts

Addresses are read from the environment and rendered on the site's proof section with explorer
links; an address that is not set renders as "not deployed yet" rather than as a plausible-looking
hex string, because a dead explorer link costs more trust than an honest gap
([`web/lib/deployments.ts`](web/lib/deployments.ts)).

| Artifact | Chain | Env var |
|---|---|---|
| `PailEscrow` | Hedera testnet (296) | `NEXT_PUBLIC_ESCROW_ADDRESS` |
| `PailEscrow` | Hedera mainnet (295) | `NEXT_PUBLIC_ESCROW_ADDRESS_MAINNET` |
| `PailSettlementRegistry` | Sepolia | `NEXT_PUBLIC_SETTLEMENT_REGISTRY` |
| Group treasury (governed Account) | Sepolia | `NEXT_PUBLIC_BLOXCHAIN_ACCOUNT` |
| HCS verdict topic | Hedera | `NEXT_PUBLIC_HCS_VERDICTS_TOPIC` |
| HCS revenue + cost ledger topic | Hedera | `NEXT_PUBLIC_HCS_LEDGER_TOPIC` |
| The demo group | Telegram | `NEXT_PUBLIC_DEMO_GROUP_URL` |
| The judge's name | ENS | `NEXT_PUBLIC_DEMO_ENS_NAME` |

---

## Track qualification

### Hedera — Most Profitable Agent

| Requirement | How Pail satisfies it | Where |
|---|---|---|
| An agent with its own Hedera account that both earns and spends | The gatekeeper has its own account. It earns forfeited deposits and appeal fees; it spends on Anthropic inference, HCS submissions and settlement gas. | [`agent/src/relayer.ts`](agent/src/relayer.ts), [`agent/src/hcs.ts`](agent/src/hcs.ts) |
| At least one payment received for work done | Every forfeit is a payment for filtering, settled on-chain by `settle(id, false, …)`. | [`contracts/src/PailEscrow.sol`](contracts/src/PailEscrow.sol) |
| At least one of its own inputs paid for | Per-message inference, priced from the API's own token counts, not estimated. | [`agent/src/pricing.ts`](agent/src/pricing.ts) |
| A revenue and cost ledger over the demo period, with transactions on HashScan | Both sides written to an HCS topic as they happen, each row carrying the transaction that produced it. The running balance is maintained in the ledger, not recomputed for display. | [`agent/src/ledger.ts`](agent/src/ledger.ts) |
| A refundable deposit that is economically possible at all | $0.50 refundable requires gas far below the stake. This is the reason the chain choice is load-bearing rather than incidental. | [Economics](#economics) |
| Public repo with setup, architecture and the economic model | This file. | — |
| *Extra:* the ledger published on HCS | A second topic, created with no admin key, so no row can be edited or deleted after the fact. | [`agent/src/hcs.ts`](agent/src/hcs.ts) |
| *Extra:* discoverable by other agents | `agent:mcp` and `agent:endpoint` text records on the ENS name. | [`packages/shared/src/ens-records.ts`](packages/shared/src/ens-records.ts) |
| *Extra:* on-chain agent identity | ERC-8004 registration linked from the name, plus an ENSIP-28 consent signature from the Hedera account itself. | [`agent/src/identity.ts`](agent/src/identity.ts) |

### ENS — Best Integration of AI Agents with ENSv2

| Requirement | How Pail satisfies it | Where |
|---|---|---|
| ENS improves identity or discoverability, and is not cosmetic | **ENS is the quote protocol.** The price, the asset, the chain, the topics, the rules the judge is held to, and the SLA all resolve from the name. There is no price API and no local config fallback: if the name does not resolve, there is no quote and nothing is charged. | [`agent/src/policy.ts`](agent/src/policy.ts) |
| A functional demo with no hard-coded values | Every policy value is read live from the resolver at request time. A hard-coded price would make the integration cosmetic and would also be a lie to the sender, because the records are public and the terms they read have to be the terms they get. | [`agent/src/policy.ts`](agent/src/policy.ts) |
| Enhanced Access Control delegation | The agent's key is delegated exactly one record: `pail:refundrate`. It cannot touch the price, the topics, the SLA or the rules, which stay with the name's owner. That delegation is what turns "the agent only publishes its refund rate" from a description of the code into a property of the name. | [`agent/src/selfreg.ts`](agent/src/selfreg.ts), [`AGENT_WRITABLE_KEYS`](packages/shared/src/ens-records.ts) |
| Publish what an agent does over MCP / A2A | `agent:mcp` and `agent:endpoint` records. | [`packages/shared/src/ens-records.ts`](packages/shared/src/ens-records.ts) |
| Link to an on-chain agent registry | ENSIP-25 record pointing at the ERC-8004 entry. | [`agent/src/identity.ts`](agent/src/identity.ts) |
| List operated accounts with signed consent | ENSIP-28. The Hedera account and the governed Account each sign their own consent — a name can claim any address, but only the address can agree to be claimed, and the UI verifies the signature before showing the two as linked. | [`agent/src/identity.ts`](agent/src/identity.ts) |
| Declare assets and chains for payment | ENSIP-31: USDC on Hedera, by CAIP-10 and CAIP-19 identifiers. | [`packages/shared/src/caip.ts`](packages/shared/src/caip.ts) |

### Bloxchain — Best Governed Agentic App

| Requirement | How Pail satisfies it | Where |
|---|---|---|
| A governed Account on a supported network | The group's treasury **is** a governed Account. Forfeits go there and nowhere else, and the treasury is set by the recipient, never by the judge. | [`contracts/src/PailEscrow.sol`](contracts/src/PailEscrow.sol) |
| An allowed action, enforced on-chain | A small forfeit is proposed by the agent and auto-settles under the Account's rules. | [`agent/src/settle.ts`](agent/src/settle.ts) |
| A rejected action, enforced on-chain | A forfeit at or above `FORFEIT_REVIEW_THRESHOLD` (default $2.00) is held for a human. If the human never approves it, `expire()` returns the deposit to the sender — the rejection path ends in the sender's wallet, not in limbo. | [`PailEscrow.expire()`](contracts/src/PailEscrow.sol), [`.env.example`](.env.example) |
| Multi-actor Accounts with split permissions | Human owner, gatekeeper agent, appeal agent. The agent proposes settlements and cannot approve its own. | [`agent/src/settle.ts`](agent/src/settle.ts) |
| Settlements traceable to the governance decision behind them | `settle()` records a `govRef`, the identifier of the governed-Account transaction that authorised that verdict, and `PailSettlementRegistry` records which verdicts were authorised. | [`contracts/src/PailSettlementRegistry.sol`](contracts/src/PailSettlementRegistry.sol) |

---

## How it works

```mermaid
sequenceDiagram
    autonumber
    actor S as Stranger
    participant TG as Telegram bot
    participant W as Stake page
    participant E as PailEscrow (Hedera)
    participant A as Gatekeeper agent
    participant G as Governed Account

    S->>TG: joins the group
    TG->>TG: restricts them, DMs a one-time link
    Note over TG,W: the link's token is in the URL fragment,<br/>so it never reaches a server log
    S->>W: opens the link, connects a wallet
    W->>E: approve exactly $0.50, then deposit(recipient)
    E-->>W: Deposited(id)
    W->>TG: /api/staked { token, escrowId }
    TG->>TG: un-restricts them
    S->>TG: posts their first message
    TG->>A: the message, sealed, plus the deposit id

    A->>A: resolve the group's terms from ENS
    A->>A: judge the message (Claude Opus 5.5)
    A->>G: propose a settlement
    alt forfeit under the review threshold
        G-->>A: approved under the Account's rules
    else forfeit at or above it
        G-->>A: held for a human
    end
    A->>E: settle(id, refund, bodyHash, reasonHash, govRef)
    E-->>S: refunded in full
    A->>A: publish the verdict and the ledger rows to HCS

    Note over E: if no verdict lands inside the SLA,<br/>expire() is permissionless and refunds the sender
```

### The three guarantees the contract is built around

1. **The money cannot be stranded.** If no verdict arrives inside the SLA, `expire()` is
   permissionless. Nobody — not the judge, not the recipient, not the deployer — can hold a
   deposit open forever by doing nothing.
2. **The judge cannot pay itself.** Forfeits go to `policy.treasury` and nowhere else, and the
   treasury is set by the recipient.
3. **Every settlement names its authority.** `settle()` records a `govRef`, so an on-chain
   transfer is traceable to the governance decision behind it.

Every deposit has exactly three ways out, and two of them do not need the agent to be working.

```mermaid
flowchart LR
  D([deposit]) --> O[Open]

  O -->|agent judges genuine| R[refund]
  O -->|agent judges spam| F[forfeit]
  O -->|SLA lapses, nobody judged| X[expire]

  R --> S([sender's wallet])
  X --> S
  F --> T([group treasury])

  subgraph PERM["permissionless - anyone can call it"]
    X
  end

  subgraph GOV["needs the governed Account's approval"]
    F
  end
```

### What happens after someone is cleared

Clearing is probationary, not permanent. A cleared member's next three posts are always read, and
a share of their later posts (`AUDIT_RATE`, default 0.15) is sampled. Two strikes revoke the
clearance; the right codes ban outright.

```mermaid
stateDiagram-v2
    [*] --> Muted: joins
    Muted --> Staked: deposit lands
    Staked --> Probation: first message refunded
    Staked --> [*]: first message forfeited
    Probation --> Cleared: three clean posts
    Probation --> Probation: strike (1 of 2)
    Cleared --> Probation: audit finds a strike
    Cleared --> Cleared: audit clears
    Probation --> Muted: two strikes, clearance revoked
    Probation --> [*]: deceptive or impersonation, banned
```

Three fairness rules hold throughout, and they are in the code rather than in this paragraph
([`bot/src/audit.ts`](bot/src/audit.ts)):

- **No retroactive clawback.** An audit never takes back money already refunded.
- **A post is never held.** Audits happen after the message is live; the room does not slow down
  because someone is being checked.
- **A refusal is not a strike.** If the agent will not make a call, that counts against the agent,
  not the member.

---

## Sponsor integrations, in detail

Three sentences, one per sponsor. Each is a claim that stops being true if you remove that
technology.

> **Hedera** — A fifty-cent refundable deposit is impossible on a chain where the fee costs more
> than the stake. That is not a detail about which chain we picked; it is the reason this market
> can exist at all.

> **ENS** — Reputation isn't a score. It's whether your name still resolves — and resolving a name
> is how you learn the price of reaching someone.

> **Bloxchain** — The agent proposes a verdict. It does not get to keep your money unreviewed, and
> it cannot spend the group's treasury alone.

### Hedera

| Piece | File | Note |
|---|---|---|
| Escrow | [`contracts/src/PailEscrow.sol`](contracts/src/PailEscrow.sol) | `deposit`, `settle`, `expire`, `sweep`, `appeal`, `resolveAppeal`. Reentrancy-guarded, pull/push isolated. |
| USDC | [`packages/shared/src/chains.ts`](packages/shared/src/chains.ts) | Through the HTS EVM facade, so a standard ERC-20 interface reaches a native Hedera token. |
| Consensus | [`agent/src/hcs.ts`](agent/src/hcs.ts) | Two topics, both created with no admin key. Nothing written can later be edited or deleted. |
| Ledger | [`agent/src/ledger.ts`](agent/src/ledger.ts) | Revenue: forfeits, appeal fees. Costs: inference, consensus, gas, ENS writes — including `audit`, inference the agent is never paid for, kept as its own category precisely so it cannot hide inside another. |
| Build target | [`contracts/foundry.toml`](contracts/foundry.toml) | `evm_version = "shanghai"`. Cancun's `PUSH0` is avoided so the same bytecode deploys on 296 and 295 without a surprise at broadcast. |

### ENS

| Piece | File | Note |
|---|---|---|
| Resolution | [`agent/src/policy.ts`](agent/src/policy.ts) | Live, per request. No cache that could serve stale terms, no config fallback. |
| Record keys | [`packages/shared/src/ens-records.ts`](packages/shared/src/ens-records.ts) | Canonical ENSIP keys where they exist; the `pail:` prefix only for genuinely app-specific fields. |
| Delegation | [`agent/src/selfreg.ts`](agent/src/selfreg.ts) | The agent recomputes its own refund rate over a rolling window and publishes it. If the rate falls too low it raises its own bar. Restraint that is checkable rather than asserted. |
| Identity | [`agent/src/identity.ts`](agent/src/identity.ts) | ERC-8004 and ENSIP-28. The consent signature is what binds a name on Sepolia to an account on Hedera, since nothing reads across. |

### Bloxchain

| Piece | File | Note |
|---|---|---|
| Proposal | [`agent/src/settle.ts`](agent/src/settle.ts) | The agent proposes; approval is somebody else's. |
| Registry | [`contracts/src/PailSettlementRegistry.sol`](contracts/src/PailSettlementRegistry.sol) | Which verdicts the governed Account authorised. |
| Threshold | [`.env.example`](.env.example) | `FORFEIT_REVIEW_THRESHOLD`, minor units. 2000000 = $2.00. |

### Anthropic

| Piece | File | Note |
|---|---|---|
| The judgment | [`agent/src/judge.ts`](agent/src/judge.ts) | Claude Opus 5.5, adaptive thinking, structured output through `zodOutputFormat`. The output of one function moves somebody's money, so it is either a well-formed verdict or an explicit refusal — there is no third state where the caller has to guess. |
| The prompt | [`agent/src/prompt.ts`](agent/src/prompt.ts) | The group's policy block is identical across every message in a group, so it is cached. |
| Fixtures | [`agent/src/scripts/run-fixtures.ts`](agent/src/scripts/run-fixtures.ts) | Checks agreement, and checks that caching is engaging — if `cache_read_input_tokens` is zero from the second call on, the prompt has a silent invalidator and the cost figure below is wrong. |

---

## Economics

The agent has to cover its own inference out of what it earns, or it is a demo rather than a
business.

| Number | Value | Where it comes from |
|---|---|---|
| Cost to judge one message | **$0.0097** | Claude Opus 5.5, about 1,480 tokens in and 190 out, plus consensus submission and gas. |
| Break-even forfeit rate | **2.2%** | Above this the gate is profitable. A farmed group runs far above it. |
| What a real member pays | **$0.00** | Refunded in full on the first message, and not charged again for as long as they keep posting in good faith. |
| Deposits a good member ever pays | **1** | The deposit is an onboarding cost, not a per-message tax. |

The asymmetry is the point: the gate's cost scales with messages, and its revenue scales with
*bad* messages. A group that nobody is farming costs almost nothing to run. A group under attack
funds itself out of the attack.

---

## Running it

### Requirements

- Node 22 or newer — the bot's store uses `node:sqlite`
- [Foundry](https://getfoundry.sh) for the contracts
- A Telegram bot token from [@BotFather](https://t.me/BotFather)
- Anthropic credentials: `ant auth login` for local work, or `ANTHROPIC_API_KEY` for a deployment
  with no browser

### Setup

```bash
git clone https://github.com/Khalid-000-ME/pail.git
cd pail
npm install

cp .env.example .env     # every value is documented in place
```

Nothing in `.env.example` has a working default. Every value the bot needs is required at startup
and the process refuses to run without it, rather than booting with a plausible-looking
placeholder and settling real money against the wrong contract.

Two values you generate yourself:

```bash
openssl rand -hex 32     # TELEGRAM_WEBHOOK_SECRET
openssl rand -hex 32     # MESSAGE_ENCRYPTION_KEY
```

`TELEGRAM_WEBHOOK_SECRET` is echoed by Telegram in the `x-telegram-bot-api-secret-token` header;
without it the webhook is an open endpoint and a forged message triggers a judgment that moves
money. `MESSAGE_ENCRYPTION_KEY` seals message bodies at rest.

### Deploy the contracts

```bash
npm run contracts:test
npm run contracts:deploy:testnet
```

Put the addresses from the output into `.env`.

### Run

```bash
npm run dev:bot      # the webhook server, :8080
npm run dev:web      # the site and the staking page, :3000
```

Then, in the group: add the bot as an admin, `/setup`, `/price 0.50`, `/topics`, `/rules`.
`/health` reports what is wired and what is not.

### A note on Telegram's rules

There is no Mini App here, deliberately. Telegram's blockchain guidelines require a Mini App that
touches crypto to be TON-only through TON Connect, and exempt ordinary bots with no Mini App
component. Pail stays on the exempt side: the bot DMs a plain `https` link that opens in the
user's own browser. That is also why the staking page mints its own one-time token rather than
using `initData`, which only exists inside a Mini App ([`bot/src/staketoken.ts`](bot/src/staketoken.ts)).

---

## Repo map

```
packages/shared/     types, schemas, reason codes, CAIP helpers, ENS record keys,
                     money maths, explorer URLs — one definition, used everywhere
agent/               the gatekeeper
  judge.ts           the single judgment call
  policy.ts          ENS resolution: the quote protocol
  prompt.ts          the system prompt and the cached policy block
  pricing.ts         per-call cost from the API's own token counts
  ledger.ts          revenue and costs, published to HCS
  settle.ts          proposes settlements to the governed Account
  selfreg.ts         recomputes and publishes its own refund rate
  identity.ts        ERC-8004 and ENSIP-28 consent
  hcs.ts             the two consensus topics
  relayer.ts         settlement transactions on Hedera
bot/                 the Telegram surface
  pipeline.ts        join → stake → post → judge → settle
  audit.ts           probation, strikes, revocation
  staketoken.ts      the one-time HMAC token in the stake link
  crypto.ts          message sealing at rest
  store.ts           node:sqlite
  handlers/          admin, join, post, appeal
contracts/           Foundry
  src/PailEscrow.sol             the deposit
  src/PailSettlementRegistry.sol what the Account authorised
web/                 Next.js — the landing page and the staking page
docs/architecture.svg
```

---

## Licence

MIT. See [LICENSE](LICENSE).
