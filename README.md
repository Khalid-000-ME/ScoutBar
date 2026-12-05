<div align="center">

<img src="docs/logo.svg" width="72" height="72" alt="">

# Scout

### It doesn't tell you how many followers they have. It tells you what a customer will cost.

<img src="docs/architecture.svg" alt="Scout architecture: a brief feeds discovery and audience-fit scoring, a ceiling engine turns the brief's economics into a hard price limit, forty negotiations run in parallel under it, and every approved deal passes through a Bloxchain governed Account into a Hedera escrow that releases only once the post is verified." width="100%">

</div>

---

## What this is

Scout buys promotional posts from very small creators, on behalf of a business, at a price derived
from what a customer is actually worth to that business.

You give it a brief: what you sell, who should see it, what counts as a conversion and what one of
those is worth to you. It finds small creators in that niche, judges how much of each audience is
plausibly yours, and works out **the most it can pay before the deal stops making money**. Then it
negotiates with forty of them at once, under that ceiling, and comes back with a slate: price,
projected conversions, cost per conversion, and the reasoning for each.

You approve the ones you want. Nothing is paid until the post exists.

Every other tool in this space quotes you reach — *47,000 followers, $400, CPM $8.50*. None of
those numbers is about your business, because nobody asked what a customer is worth to you. Scout
quotes you **$70, twenty-four signups, $2.92 each**, and publishes the working.

The commission is **15% flat** on approved deal value, visible to both sides, with no markup on
the creator's fee.

---

## The one claim worth checking

> **The agent cannot sell the business a losing deal, even if its own prompt is compromised.**

That is a strong claim and it is the reason this is a contract and not a dashboard. Three things
make it true rather than aspirational:

1. **The model never sets a price.** It is asked for an audience-fit score and a conversion range,
   and it is never shown the budget or the target margin — the only two inputs it would need to
   reason towards a number. The ceiling is arithmetic over what it judged
   ([`packages/shared/src/price.ts`](packages/shared/src/price.ts)).
2. **The contract refuses the approval.** `PromoDeal.approve` reverts whenever
   `priceMinor > ceilingMinor`, including when the business itself is the caller, and including
   when the price has been written into storage behind `quote`'s back — there is a test that pokes
   the slot directly to prove it.
3. **The concession engine has no model in it.** The words of a negotiation are worth generating;
   the figures are not. A function decides how much to concede, deterministically, and it cannot
   name a figure above the ceiling at any point in the exchange
   ([`agent/src/negotiate/concede.ts`](agent/src/negotiate/concede.ts)).

An agent that can be talked into a higher number has not solved the problem it looks like it
solved.

---

## Verify it yourself

Nothing below needs a deployment, an API key, or our help. From a clean clone:

| What | Command | What it proves |
|---|---|---|
| The escrow | `npm run contracts:test` | 42 tests, organised around the contract's five claims: the ceiling holds, nothing moves without the business, no creator is paid before the post, neither side can be blocked from finishing, and the quote's timestamp cannot be rewritten. |
| The agent and the shared core | `npm test` | 119 tests across three workspaces: the price engine against the worked example, the concession ladder against a refusing and an over-ceiling counterparty, eligibility, the floor book's publication threshold, the server's approval rules, and a corpus test that no published record can carry a plaintext handle. |
| The site | `npm run dev:web` | The argument, the ceiling animated, a worked slate and a worked ledger — at `localhost:3000`. |

### Deployed artifacts

Addresses are read from the environment and rendered on the site's proof section with explorer
links; an address that is not set renders as "not deployed yet" rather than as a plausible-looking
hex string, because a dead explorer link costs more trust than an honest gap
([`web/lib/deployments.ts`](web/lib/deployments.ts)).

| Artifact | Chain | Env var |
|---|---|---|
| `PromoDeal` | Hedera testnet (296) | `NEXT_PUBLIC_PROMODEAL_ADDRESS` |
| `PromoDeal` | Hedera mainnet (295) | `NEXT_PUBLIC_PROMODEAL_ADDRESS_MAINNET` |
| The business's governed Account | Sepolia | `NEXT_PUBLIC_BLOXCHAIN_ACCOUNT` |
| HCS assessment topic | Hedera | `NEXT_PUBLIC_HCS_ASSESS_TOPIC` |
| HCS negotiation topic | Hedera | `NEXT_PUBLIC_HCS_NEG_TOPIC` |
| HCS deal topic | Hedera | `NEXT_PUBLIC_HCS_DEALS_TOPIC` |
| HCS revenue + cost ledger | Hedera | `NEXT_PUBLIC_HCS_LEDGER_TOPIC` |
| The roster root | ENS | `NEXT_PUBLIC_ENS_NAME` |

**Live on Hedera testnet (296).** Both addresses below were written by `script/record.mjs` from
Foundry's broadcast file, so they are downstream of a transaction rather than of a sentence
([`deployments/296.json`](deployments/296.json)).

| | Address |
|---|---|
| `PromoDeal` | [`0xEf5b99b7e96D2369D3696f2f409630DbdBDBe4f3`](https://hashscan.io/testnet/contract/0xef5b99b7e96d2369d3696f2f409630dbdbdbe4f3) |
| `TestUSDC` (faucet, testnet only) | [`0x395D40C6edbD140b1366E179dd4346F73D4e81b8`](https://hashscan.io/testnet/contract/0x395d40c6edbd140b1366e179dd4346f73d4e81b8) |

A deployed address proves a contract exists. It does not prove money moves the way the contract
claims, so two deals were run end to end on it — quote, approval, escrow, delivery, settlement —
and every step is a hash you can open ([`deployments/296.proof.json`](deployments/296.proof.json),
and the site's [On chain](web/app/chain/page.tsx) page). The creator received $68.00 and $42.00,
the fee recipient $10.20 and $6.30, and the escrow finished holding nothing both times.

The agent is a **different key from the business**, so the two calls that have to fail were made by
two different signers and really failed:

| Caller | Call | Reverted with |
|---|---|---|
| agent | `approve(bytes32)` | `NotBusiness` |
| business | `quote(...)` | `NotAgent` |

That pair is the safety claim. Money moving is the easy half.

What is **not** deployed, stated plainly: the HCS topics, the ENS roster, and anything on mainnet.
The treasury and the fee recipient are still the business's own address, and the business address
is a plain EOA rather than a governed Account.

---

## How it works

### 1. The brief

```ts
interface Brief {
  product: string;                 // what you sell
  audience: string;                // who should see it
  conversionDef: string;           // "a free-trial signup"
  valuePerConversionMinor: string; // what one is worth to you
  targetMarginBps: number;         // 6000 = keep 60%
  budgetMinor: string;
  deadline: string;
  excludeHandles: string[];        // enforced in code, never in a prompt
}
```

The last four lines are what makes this different from a creator search box. Without a conversion
definition and a value, there is no ceiling, and without a ceiling the agent is just haggling.

### 2. Discovery and fit

Several thousand candidates go through a cheap model with the rubric cached in the system block —
one score, one line, no decision. The survivors go through `claude-opus-5-5` with adaptive
thinking for a real judgement.

Splitting the pass in two is not an optimisation, it is what makes the campaign affordable: the
cache is the difference between roughly $16 and roughly $200 for a pool sweep, and every call
returns its `cacheReads` so a run can assert the cache is engaging rather than hope.

The deep pass returns a fit score, a conversion range and a confidence that has to match the
range's width. It does not return a price.

### 3. The walk-away price engine

```
reachable       = followers × observed_reach_rate
relevant        = reachable × fit_fraction          # judged, not counted
conversions_est = relevant × conv_rate_est          # judged, with a stated range
max_value       = conversions_est × value_per_conversion
ceiling         = max_value × (1 − target_margin)
open_at         = min(creator_rate_card, ceiling) × open_factor
```

Worked through, on a real shape of candidate: 6,000 followers at 5% observed reach is 300
reachable; 70% of that reach being in the market is 210 relevant people; 11% of those converting
is 23 signups; at $8 each that is $184 of value; keeping a 60% margin leaves **$73.60**. Their
rate card says $150. It settled at **$68** — $2.96 a signup.

Two rules, and neither is a guideline:

- The ceiling is a hard stop, enforced in the governed Account and in the contract.
- The conversion estimate must carry an explicit range and a confidence, and both are shown to the
  business. A point estimate here would be a lie with a decimal place on it.

### 4. Forty negotiations

Concurrent, each under its own ceiling. Six turns, hard. A no is permanent — recorded against the
handle hash and honoured before the next campaign's discovery ever runs. The agent never implies a
budget or an urgency it does not have, never quotes a creator's own engagement numbers back at
them to argue the price down, and never asks for anything the brief did not authorise.

When somebody holds above the ceiling, it says so plainly and stops. There is no escalation path
to a human for an exception, because the contract would refuse the approval anyway.

The policy is frozen, hashed from disk, and published with every negotiation record
([`agent/src/negotiate/policy.md`](agent/src/negotiate/policy.md)), so a creator who was approached
can check which rules applied rather than take our word for it.

### 5. The slate, and the approval

One row per creator: price, projected conversions, **cost per conversion**, the confidence range,
the agent's reasoning, and an inline warning where two creators' audiences overlap.

Approval goes through the business's Bloxchain governed Account, one deal at a time:

| action | rule |
|---|---|
| discover, score, negotiate | auto |
| **commit to any deal** | **held for business approval, always, at any size** |
| escrow an approved deal | auto |
| release escrow | auto, and only on a verified deliverable |
| transfer funds out | held |
| negotiate above the ceiling | **blocked, not held** |

There is no threshold below which the agent may commit on its own. A one-cent deal takes the same
approval as a thousand-dollar one, and there is a test that says so.

### 6. Escrow, verify, settle

On approval the business's treasury escrows the price and the commission together. The creator
writes and publishes their own post, in their own words. The agent fetches it, hashes it as
fetched, and marks delivery; `settle` then pays the creator and takes the commission, and it is
callable by anyone, so a creator who has delivered never needs Scout's cooperation to get paid.

If nothing is delivered by the deadline, `expire` refunds the price **and** the fee to the
business, and it is permissionless for the mirror-image reason.

---

## Sponsor integrations, in detail

### Bloxchain — review before settle

This is the primary track, and review-before-settle is the product flow rather than a safety
feature bolted on the side of it. The pitch is one sentence: *the agent did forty negotiations,
you did twelve approvals, and nothing moved without you.*

The ceiling guard is the part worth looking at. A governed Account that can only hold an action
for review would still be useful; one that can enforce a numeric constraint means an
over-ceiling deal never reaches a human's queue at all, so nobody is ever asked to rubber-stamp
something the economics already rule out. Both that and the contract's own check are tested.

### Hedera — the unit economics

Deals are $20 to $200 and commissions $3 to $30. A thirty-cent settlement fee destroys that
arithmetic. This business is not *cheaper* on Hedera, it is arithmetically impossible anywhere
that charges more than a cent to move money — which is also why the demo-window ledger is a real
number rather than a projection.

USDC moves through the HTS EVM facade, which returns a polite `false` rather than reverting when a
transfer cannot be made. The escrow checks the return value, and there is a test with a token that
fails silently, because a contract that read that as success would mark money escrowed while it
was still in the treasury.

### HCS — the timestamp on the projection

The valuable field is the date. Anyone can claim a conversion rate after a campaign; only an
unforgeable consensus timestamp proves the projection predated the outcome. Four topics, created
without admin keys — a topic whose rules can be changed later proves nothing about the records
already on it.

Privacy is enforced structurally rather than by convention. No published record carries a
plaintext handle, a creator's name, a URL or a full transcript, and the test that guarantees it
walks every published schema and fails the build on a field called `username`
([`packages/shared/test/shared.test.ts`](packages/shared/test/shared.test.ts)). A permanent,
public, named judgement that somebody's audience is worthless is a harm with no upside to this
product.

### ENS — the rate card as a protocol

A creator's price band, payout address and terms live at
`<handleHash7>.roster.scout.eth`. Resolving that name is how a second business — or another
team's agent — reads what this creator costs, without asking Scout's database and without trusting
Scout's answer.

A roster name publishes a **band**, never an exact settled figure, and only once at least three
deals exist to compute it over. An exact floor published against a creator's own name would be a
number every future buyer anchors to: we would be using a creator's cooperation to permanently
reduce what they can charge.

### Anthropic

`claude-opus-5-5` with adaptive thinking for the assessment, `claude-haiku-5-5` for the wide pass,
structured output through `zodOutputFormat`, and the rubric cached on the system block. A
malformed assessment is retried, never patched: a repaired judgement is a published claim the
agent never made.

---

## Economics

One campaign, worked through:

| line | amount |
|---|---|
| discovery — ~4,000 candidates, cheap model, brief cached | −$16 |
| assessment — 60 candidates, `claude-opus-5-5`, adaptive | −$2 |
| negotiation — 40 conversations, ~15 turns each | −$24 |
| Hedera escrows, settlements, consensus | −$0.50 |
| approved deal value — 20 creators, ~$70 each | $1,400 |
| **commission at 15%** | **+$210** |
| **net** | **+$167** |

Positive on the first campaign, with **no capital at risk**: the business's money funds the deals
and sits in escrow until a post is verified. Scout never fronts anything, which is why there is no
creator-payout line in its ledger.

A second brief in the same niche reuses most of the candidate pool and the floor book, so the
marginal cost of campaign two is roughly the negotiation line alone. **Scout gets cheaper per
campaign as the floor book grows** — the same mechanism as the moat.

### The one thing not to overclaim

Five days cannot prove a conversion rate, and nothing here pretends otherwise. What is provable is
that the projection was written and timestamped before the campaign ran. Treat the conversion
figures as the agent's reasoning, checkable after the fact, not as a measurement.

---

## The floor book

Scout owns no inventory and has no exclusive relationships. The only durable asset is the record
of what small creators in a given niche actually accept, which exists nowhere else because every
other party to these negotiations is a brand that does three of them a year.

**Published:** aggregate accepted-price bands per niche, at `/index` and under `scout.eth`. The
only real source of promo pricing anybody can look up.

**Private:** any individual creator's floor, and specifically the concession path — every figure
named on the way to a settlement, which is what reveals where a particular person would have
stopped. Recorded locally, published only as an aggregate, and disclosed in the standard terms.

Every outcome is recorded, not only the agreements. A book of agreements is a survivor list: it
would say what people accept and nothing about how often they refuse, which is half of what an
opening offer needs to know.

---

## Running it

### Requirements

- Node 22 or newer
- [Foundry](https://getfoundry.sh) for the contracts
- Anthropic credentials: `ant auth login` for local work, or `ANTHROPIC_API_KEY` for a deployment
  with no browser

### Setup

```bash
git clone https://github.com/Khalid-000-ME/pail.git
cd pail
npm install

cp .env.example .env     # every value is documented in place
```

Nothing in `.env.example` has a working default. Every value is required at startup and the
process refuses to run without it, rather than booting with a plausible-looking placeholder and
settling real money against the wrong contract.

### Deploy the contracts

```bash
npm run contracts:test
npm run contracts:deploy:testnet
```

Put the addresses from the output into `.env`.

### Run

```bash
npm run dev:server   # the REST surface, :8080
npm run dev:web      # the site, :3000
npm run campaign     # run a brief end to end
```

---

## Repo map

```
packages/shared/     one definition of everything, used everywhere
  types.ts           Brief, Candidate, Assessment, Negotiation, SlateRow, LedgerRow
  price.ts           the walk-away engine: ceiling, opening offer, cost per conversion
  reason-codes.ts    the closed vocabulary; the code forces the verdict
  schemas.ts         every wire shape, and PUBLISHED_SCHEMAS for the privacy test
  ens-records.ts     the namespace, the write-once keys, the price band
  money.ts caip.ts chains.ts

agent/
  eligibility.ts     rules, not judgements - checked before any prompt
  discover/fit.ts    the wide pass, and the shortlist
  assess/rubric.md   frozen, hashed, published with every assessment
  assess/prompt.ts   what the model sees; never the budget, never the margin
  assess/assess.ts   the deep pass; the arithmetic overrules the judgement
  price/ceiling.ts   the brief and the metrics, mapped onto the engine
  negotiate/policy.md    frozen, hashed, published with every negotiation
  negotiate/concede.ts   the concession ladder, with no model in it
  floorbook/         every outcome; the median open; the published bands
  pricing.ts         per-call cost from the API's own token counts

contracts/
  src/PromoDeal.sol  quote → approve → escrow → deliver → settle, and the ceiling
  test/              42 tests, one per claim the contract makes

server/src/routes.ts a pure function over a store; the business names the keys

web/                 Next.js
  app/page.tsx       the argument
  app/slate/         the screen the product resolves to
  app/ledger/        what it earned and what it cost
docs/architecture.svg
```

---

## Licence

MIT. See [LICENSE](LICENSE).
