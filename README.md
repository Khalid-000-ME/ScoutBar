<div align="center">

<img src="docs/logo.svg" width="72" height="72" alt="Scout Bar">

# Scout Bar

### Brand promos priced in cost-per-signup.

**The agent negotiates. You approve the payment in USDC.**

<img src="web/public/brands/hedera.svg" height="28" alt="Hedera">&nbsp;&nbsp;&nbsp;
<img src="web/public/brands/ens.svg" height="28" alt="ENS">

</div>

---

## What it is

Scout Bar buys promotional posts from small creators on behalf of a business. The price comes from what one customer is worth to that business, not from the creator's follower count.

The business states what it sells and what one signup is worth. A team of agents, run by a lead agent, scores how well each creator's audience fits. It turns that into a hard price ceiling per creator and negotiates under it. Then it hands the business a slate of deals. A deal the business approves is paid in USDC from an escrow contract on Hedera, which releases the money only once the post is delivered.

## Proof it runs

**Escrow contract, live on Hedera testnet (chain 296), settling in Circle's USDC:**

| | |
|---|---|
| `PromoDeal` | [`0xF9f824931BDC7E30d0fF9BAd49861b55c8259D0E`](https://hashscan.io/testnet/contract/0xf9f824931bdc7e30d0ff9bad49861b55c8259d0e) |
| Deployed in | [`0xa37628b0…69bbab`](https://hashscan.io/testnet/transaction/0xa37628b089765c5113fdfc8885f073e24c73efa09309faa485b767175869bbab) |
| Settles in | Circle's testnet USDC, HTS token [`0.0.429274`](https://hashscan.io/testnet/token/0.0.429274) |

There is no mock token in this repository. The contract takes a real USDC address or it does not deploy.

**One deal, quoted to settled, every step on chain** ([`deployments/296.proof.json`](deployments/296.proof.json)):

| Step | Who signs | What happened | Transaction |
|---|---|---|---|
| associate | anyone | The escrow associates itself with the USDC token (required on Hedera) | [`0xda15f596…3bf915`](https://hashscan.io/testnet/transaction/0xda15f59657da1e2ef7ed6ce5b686181bf442fd5ac6d2bae5f9819fecc73bf915) |
| allowance | treasury | The treasury lets the escrow pull USDC | [`0x60821db9…e215926`](https://hashscan.io/testnet/transaction/0x60821db9274046fd439374ecf913892fd6f5f6531319f887c8bc31448e215926) |
| quote | agent | $10.00 quoted under a $14.00 ceiling | [`0xa6986cca…ed4460`](https://hashscan.io/testnet/transaction/0xa6986cca2d5986b0b8abf4e870ac99edc681c825e1b61f42eb1eaf6053ed4460) |
| approve | business | Only the business address can approve | [`0xf54f5a48…7c711`](https://hashscan.io/testnet/transaction/0xf54f5a4839b3f637e1a03dae48938e7d8d179bf7db99b0e55a291c73e197c711) |
| escrow | treasury | $11.50 USDC (price plus 15%) moves into the contract | [`0x360f324a…85febe`](https://hashscan.io/testnet/transaction/0x360f324aa239a2afd3447a9e98baedac20befb6e9e516011520f480a0c85febe) |
| deliver | agent | The post's hash is recorded | [`0x12d95aef…78d311`](https://hashscan.io/testnet/transaction/0x12d95aefdf27cb748534d9169282918bc2f56ead4bb2d0d46a4550c3ba78d311) |
| settle | anyone | Creator receives 10.000000 USDC and the fee recipient 1.500000, in one transaction | [`0xe70861ce…827503`](https://hashscan.io/testnet/transaction/0xe70861ce5ce649380db1f6bd71a2efbb32b60d65e4eb0562d8fb286e35827503) |

**Calls that must fail, and did**, made by two separate keys:

| Caller | Call | Reverted with |
|---|---|---|
| agent | `approve(bytes32)` | `NotBusiness` |
| business | `quote(...)` | `NotAgent` |

**Run it again yourself.** `npm run sim:guards` drives a fresh deal through the deployed contract and checks five refusals along the way: `AboveCeiling` for a price over the ceiling, then `WrongState` for escrow before approval, payout before anything is escrowed, payout before the post is delivered, and paying the same deal twice. Every step appears live on the app's **Runs** page with a HashScan link. See [SIMULATIONS.md](SIMULATIONS.md).

## Sponsor technology

| Technology | What it does in Scout Bar | Where in the code | Proof |
|---|---|---|---|
| <img src="web/public/brands/hedera.svg" height="16"> **Hedera** | Escrow contract. Holds USDC from approval until delivery, pays the creator and the 15% fee in one transaction, and refunds both if the deadline passes | [`contracts/src/PromoDeal.sol`](contracts/src/PromoDeal.sol) | [Contract on HashScan](https://hashscan.io/testnet/contract/0xf9f824931bdc7e30d0ff9bad49861b55c8259d0e) |
| **Hedera Token Service** | USDC is an HTS token. The escrow associates itself through the HTS precompile at `0x167` before it can hold it | [`PromoDeal.sol#L210`](contracts/src/PromoDeal.sol#L210) | [associate tx](https://hashscan.io/testnet/transaction/0xda15f59657da1e2ef7ed6ce5b686181bf442fd5ac6d2bae5f9819fecc73bf915) |
| **Circle USDC** | The only currency deals settle in | [`deployments/296.json`](deployments/296.json) | [Token `0.0.429274`](https://hashscan.io/testnet/token/0.0.429274) |
| <img src="web/public/brands/ens.svg" height="16"> **ENS** | Each creator's public rate card. The record schema and namespace are defined: a price band and payout address at `<hash7>.roster.scout.eth`, so any other buyer can read a creator's rate without asking Scout Bar | [`packages/shared/src/ens-records.ts`](packages/shared/src/ens-records.ts) | Record schema and namespace defined |
| <img src="web/public/brands/bloxchain.png" height="16"> **Bloxchain** | Review before settle: the business's governed Account becomes the approval step, so no deal commits without a human, and an over-ceiling deal is blocked before it reaches the queue | Approval flow, see [What's next](#whats-next) | Next |
| **NVIDIA Nemotron** | Runs every agent that reasons in language: the lead agent's tool calls, fit scoring, negotiation messages and brief intake | [`web/lib/nvidia.ts`](web/lib/nvidia.ts) | Live run in the app's chat |

---

## Architecture

<img src="docs/architecture.svg" alt="Scout Bar architecture: the business's brief goes to a lead agent, which calls Scout, Pricer, Negotiator and Closer agents in turn. The negotiator talks to a simulated creator. Agreed deals go to the business for approval (Bloxchain governed Account, next), then into the PromoDeal escrow on Hedera testnet, which pays the creator and the 15% fee in USDC. ENS roster records hold each creator's price band." width="100%">

Solid boxes are live. Dashed boxes are either next (Bloxchain approval, ENS roster writes) or the simulated creator that plays the other side of a negotiation.

## The agents

Scout Bar is a multi-agent system. A **lead agent** orchestrates four specialists, calling each one as a tool. The lead is a language model and decides what happens next. The tools enforce the order: if the lead asks for a negotiation before anything is priced, the tool refuses and tells it why.

| Agent | Kind | Job |
|---|---|---|
| **Lead** | model (Nemotron, tool calling) | Plans the run and calls the specialists in order |
| **Scout** | model | Reads each creator's recent posts and returns a fit score (0–100) and a conversion range. It never sees or returns a price |
| **Pricer** | rules | Turns fit, reach and conversion into a hard price ceiling with `ceilingFor` from `@scout/shared` |
| **Negotiator** | rules + model | Fixed concession rules decide every number, up to six turns. The model only writes the words of each message |
| **Simulated creator** | model | Plays the creator's side, with a private minimum that is enforced in code, so a negotiation runs end to end in the demo |
| **Closer** | rules | Ranks agreed deals by cost per projected customer, drops any that would exceed the budget, and hands the rest to the business. Moves no money |

```mermaid
flowchart TB
  B([Business brief]) --> L

  subgraph AG["Agents · web/lib/agents"]
    L[["Lead agent<br/>tool calling"]]
    L -->|scout_creators| S[Scout<br/>fit + conversion range]
    L -->|price_shortlist| P[Pricer<br/>ceilingFor]
    L -->|negotiate| N[Negotiator<br/>concession rules]
    L -->|hand_to_business| C[Closer<br/>budget check]
    N <-->|up to 6 turns| SC[Simulated creator]
  end

  C -.->|slate| A{{Business approves}}

  subgraph HED["Hedera testnet"]
    E[(PromoDeal escrow)]
  end

  A -->|escrow price + 15% USDC| E
  E -->|on delivery| CR([Creator paid])
```

The agent run ends at the slate. Approval and escrow are the business's steps, shown on chain by the quote page's approve flow and the simulations above. The run streams to the chat as newline-delimited JSON, so every agent's step appears as it happens ([`web/app/api/agents/route.ts`](web/app/api/agents/route.ts)). Per-creator scoring and negotiations run in parallel.

Three rules hold whatever any model says:

1. **No model produces a price or a ceiling.** The Scout returns fit and a conversion range. The ceiling is arithmetic in [`packages/shared/src/price.ts#L69`](packages/shared/src/price.ts#L69), the same function anyone can rerun to audit a deal.
2. **No agreed price is above its ceiling.** The concession rules ([`web/lib/agents/concede.ts`](web/lib/agents/concede.ts)) can never name a figure above it, `apply` throws if an acceptance would exceed it, and the contract reverts with `AboveCeiling` on both `quote` and `approve`.
3. **No money moves without the business.** The agents stop at a slate. `approve` is `onlyBusiness`, and `escrow` is `onlyTreasury`.

## The ceiling

```
reachable          = followers × observed reach rate
relevant audience  = reachable × fit score
projected signups  = relevant audience × conversion rate (judged, with a low–mid–high range)
ceiling            = projected signups × value per signup × (1 − share the business keeps)
open at            = min(creator's rate card, ceiling) × opening factor
```

The model judges the audience. Everything after that is code. The ceiling is fixed before the first message is sent, and the agent cannot be talked above it.

## The escrow

```mermaid
sequenceDiagram
  participant Agent as Scout Bar agent
  participant Biz as Business
  participant Esc as PromoDeal (Hedera)
  participant Cr as Creator

  Agent->>Esc: quote(price, ceiling) — reverts if price > ceiling
  Biz->>Esc: approve — business only
  Biz->>Esc: escrow — price + 15% in USDC
  Agent->>Esc: markDelivered(post hash)
  Note over Esc: settle is permissionless
  Esc->>Cr: price in USDC
  Esc->>Agent: 15% fee
```

```mermaid
stateDiagram-v2
  [*] --> Quoted: quote (agent)
  Quoted --> Approved: approve (business)
  Approved --> Escrowed: escrow (treasury)
  Escrowed --> Delivered: markDelivered (agent)
  Delivered --> Settled: settle (anyone)
  Escrowed --> Expired: expire after deadline (anyone)
  Settled --> [*]
  Expired --> [*]: price and fee refunded
```

| Function | Who may call | Line |
|---|---|---|
| `quote` | agent | [`L249`](contracts/src/PromoDeal.sol#L249) |
| `approve` | business | [`L310`](contracts/src/PromoDeal.sol#L310) |
| `escrow` | treasury | [`L353`](contracts/src/PromoDeal.sol#L353) |
| `markDelivered` | agent | [`L290`](contracts/src/PromoDeal.sol#L290) |
| `settle` | anyone | [`L372`](contracts/src/PromoDeal.sol#L372) |
| `expire` | anyone, after the deadline | [`L391`](contracts/src/PromoDeal.sol#L391) |

`settle` and `expire` are permissionless on purpose. A creator who has delivered never needs Scout Bar's cooperation to get paid, and a business whose post never ran gets its money back without asking.

The fee is capped in the contract at `MAX_FEE_BPS = 1500` ([`L87`](contracts/src/PromoDeal.sol#L87)). USDC on Hedera moves through the HTS facade, which can return `false` instead of reverting. The escrow checks the return value and reverts with `TransferFailed`.

## Business model

Scout Bar earns a **15% fee on settlement only**, paid by the contract in the same transaction as the creator. There is no subscription, and no fee on a post that never runs: if nothing is delivered by the deadline, `expire` refunds the price and the fee.

---

## Verify it yourself

| What | Command | Result |
|---|---|---|
| Shared core, agent and server | `npm test` | 119 tests, all passing: the price engine, the concession rules against refusing and over-ceiling counterparties, eligibility, the floor book, the server's approval rules, and a test that no published record carries a plaintext handle |
| The escrow contract | `npm run contracts:test` | 42 Foundry tests: the ceiling holds, nothing moves without the business, no creator is paid before delivery, neither side can be blocked from finishing |
| The deployed contract | `npm run sim:guards` | A fresh deal on Hedera testnet with five refusals checked |
| The agents | `npm run dev`, then open `/campaigns/new` | Describe a product and what a signup is worth, then press **Run the agents** |

## Running it

### Requirements

- Node 22 or newer
- [Foundry](https://getfoundry.sh) for the contracts
- An NVIDIA API key ([build.nvidia.com](https://build.nvidia.com)) for the agents

### Setup

```bash
git clone https://github.com/Khalid-000-ME/pail.git
cd pail
npm install
cp .env.example .env
```

Create `web/.env.local` (gitignored) with:

```
NVIDIA_API_KEY=<your key>
HEDERA_RPC=https://testnet.hashio.io/api
PROMODEAL_ADDRESS=0xF9f824931BDC7E30d0fF9BAd49861b55c8259D0E
USDC_ADDRESS=0x0000000000000000000000000000000000068cda
CREATOR_PAYOUT=<creator EVM address>
BUSINESS_PK=<business private key>
AGENT_PK=<agent private key>
```

`NVIDIA_MODEL` optionally overrides the default model, `nvidia/nemotron-3-ultra-550b-a55b`. The business wallet needs testnet USDC from [faucet.circle.com](https://faucet.circle.com) (choose Hedera testnet).

### Run

```bash
npm run dev            # the app at localhost:3000
npm run sim:deal       # one deal through the deployed escrow
npm run sim:guards     # the refusals
npm run sim:campaign   # three deals at different prices
```

### Deploy your own escrow

```bash
npm run contracts:test
npm run contracts:deploy:testnet
```

## The app

| Page | What it shows |
|---|---|
| `/` | The idea in one screen, and the on-chain proof |
| `/campaigns/new` | Brief intake in chat, then the live agent run |
| `/campaigns/[id]` | A campaign: chat, dashboard, quotes, posts and brief |
| `/runs` | Every simulation step as it happens, with HashScan links |
| `/chain` | Deployed contracts and proof transactions |
| `/deck` | The pitch deck |

## Repo map

```
packages/shared/          one definition of everything
  price.ts                ceilingFor, openAt: the ceiling arithmetic
  ens-records.ts          the roster namespace and record keys
  types.ts schemas.ts     every shape, and the privacy test's schema list

web/                      Next.js app
  lib/agents/             the multi-agent system
    orchestrator.ts       the lead agent and its four tools
    concede.ts            the concession rules, no model in them
    pool.ts               the sample creator pool
    types.ts              agent ids and the streamed event
  lib/nvidia.ts           Nemotron chat and tool calling
  app/api/agents/         streams a run to the chat
  app/api/brief/          brief intake
  app/api/live/           drives the escrow on Hedera testnet
  components/deck/        the pitch deck

agent/                    the assessment and negotiation library
  negotiate/policy.md     the negotiation policy, hashed
  negotiate/concede.ts    the original concession rules
  assess/rubric.md        the assessment rubric, hashed
  floorbook/              every negotiation outcome, aggregated into price bands

contracts/
  src/PromoDeal.sol       quote → approve → escrow → deliver → settle
  test/                   42 tests

scripts/sim.mjs           simulations against the deployed contract
deployments/              addresses and proof transactions per chain
docs/architecture.svg
```

## What's next

- **Bloxchain review-before-settle.** Make the business's Bloxchain governed Account the approval step. Every deal is held for the business, and the ceiling is enforced as a policy, so an over-ceiling deal never reaches the review queue.
- **ENS roster writes.** Publish each creator's price band to `<hash7>.roster.scout.eth` once three deals exist to compute it over, so other buyers and agents can read a creator's rate without asking us.
- **Live discovery.** Feed the Scout agent from creator platforms instead of the sample pool.
- **Hedera Consensus Service.** Timestamp each projection before the campaign runs, so the forecast provably predates the outcome.

## Licence

MIT. See [LICENSE](LICENSE).
