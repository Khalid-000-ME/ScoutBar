# Demo script (about 5 minutes)

Spoken lines are in quotes. Actions are in brackets. Say each line, then do the action.

## Before you start (not on stage)

- Start the app with `npm run dev`. Check the business wallet holds at least 3.5 USDC (open `/api/wallet`; it reports `usdcMinor`, so 3500000 is 3.5 USDC). Top up at faucet.circle.com, choosing Hedera testnet.
- Open three tabs: `/deck`, `/campaigns/new` and `/runs`. Have a terminal open at the repo root.
- Do not run any simulation before the demo, because each one spends testnet USDC. The full script spends about 3.1 USDC: `sim:deal` 1.15, `sim:guards` 0.58, and one slate escrow (price plus 15%).
- Press F on `/deck` for full screen. Press H to hide the controls.

All demo amounts are small on purpose: a price of $1.00 under a $1.50 ceiling. A deal costs $1.15, which is the price plus the 15% fee.

## 1. The problem (deck, slides 1 to 3, about 60 seconds)

[Title slide] "This is Scout Bar. Brand promos priced in cost-per-signup. The agent negotiates, and you approve the payment in USDC."

[Slide 2, followers to customers] "Here is the problem. A sponsored post is priced on followers and paid up front. Only a fraction of those followers see it, and fewer become customers. The brand pays for the wide end and hopes for the narrow end."

[Slide 3, the ceiling] "So we start from a different number: what is one customer worth to you? From that, each creator gets a price ceiling: projected customers, times what a customer is worth, times the share you are willing to spend. It is plain arithmetic in code, fixed before the first message."

## 2. The agents, live (about 2 minutes)

[Slide 4, the agent team] "Scout Bar is a team of agents run by a lead. The lead calls each specialist as a tool. The Scout reads creators and scores fit. The Pricer sets each ceiling with rules, not a model. The Negotiator writes the messages, but every number in them comes from fixed concession rules, six turns at most. The Closer keeps the campaign inside its budget and hands deals to you."

[Open `/campaigns/new`. Type: `We sell a Postgres backup tool, a trial signup is worth twelve bucks, budget 90`] "A business describes what it sells in plain words. A model reads it and fills in the brief. Even 'twelve bucks' works."

[Point at the brief card] "The most it will pay per signup is already fixed."

[Press Run the agents. The run takes about a minute and a half. Talk over it.] "Watch the lead hand work to each agent. The Scout searches Bluesky for real creators in this niche and scores each one in parallel. Each projection is timestamped on Hedera before any deal exists. The Pricer puts a ceiling on each one. Now the negotiations run at the same time. On the other side is a simulated creator agent, so you can see a full negotiation end to end. When a creator asks for more than their ceiling, the negotiator walks away. It cannot be talked above it."

[When the black Closer line appears] "Here are the deals that came in under their ceilings and inside the budget. Nothing is committed yet."

[On the slate, press Approve & escrow on a deal that fits the wallet] "Approving is a governed request on the business's Bloxchain Account. The agent only drafts it and holds no key on the Account. The business key signs it (in this demo the server holds that key) and a separate relay submits it. A request the agent signs itself is refused on chain. Once Bloxchain says completed, the approval and the USDC escrow go to Hedera."

[Point at the links that appear: bloxchain, quote, approve, escrow] "Every one of these is a real transaction you can open."

## 3. The proof, live on chain (about 60 seconds)

[Open `/runs` on screen, with a terminal beside it] "Now I will run a real deal. This is Hedera testnet, real USDC and a real contract. Nothing is mocked. Watch this page while I run one command."

[In the terminal, run `npm run sim:deal`. Each step appears on `/runs` within a few seconds. Talk over it using the lines below.]

1. Quote: "The agent quotes one dollar. Its ceiling is a dollar fifty, and that ceiling is written into the contract."
2. Approve: "Only the business can approve. If the agent tries it, the contract rejects it."
3. Escrow: "My USDC leaves the treasury and sits in the contract: one dollar fifteen, the price plus the 15% fee. The creator has not been paid yet."
4. Mark delivered: "The agent records the post's hash on chain. No money moves."
5. Settle: "Anyone can press this once the post is delivered. The creator receives exactly one dollar, and the fee goes in the same transaction."

[Click a HashScan link on `/runs`] "Here is the transaction, public and checkable."

## 4. Bloxchain guardrails, allowed and rejected (about 30 seconds; required for the Bloxchain prize video)

[In the terminal, run `npm run blox:demo`. It costs only Sepolia gas.] "One governed Account. The business's signed action is allowed and completes. The agent signs the same action itself and the Account rejects it on chain: SignerNotAuthorized. And a transfer of a token that isn't on the allowlist is rejected: TargetNotWhitelisted." [Open one of the rejected links on Etherscan.]

## 5. What the contract refuses (about 30 seconds, optional)

[In the terminal, run `npm run sim:guards`. It costs 0.58 USDC.] "Now the failures. A quote above the ceiling is refused. Escrow before approval is refused. A payout before the post is delivered is refused. A deal cannot be paid twice. The rules are enforced by the contract, not by trusting us."

## 6. Close (deck, last slide)

[Slides 5 to 7: escrow, the refusals, the fee. One line each if you have time.] "The escrow releases only on delivery. The contract refuses everything out of order. And Scout Bar earns its 15% only when a post runs."

[Last slide] "Pay for customers, not followers. The ceiling is set before the first message, you approve every deal, and the money moves only when the post is verified. That is Scout Bar."

## If something goes wrong

- A deal's Approve & escrow is greyed out: the wallet cannot cover price plus 15%. Pick a cheaper deal or top up at faucet.circle.com.
- The agent run stalls or errors: it needs NVIDIA's API and takes about 90 seconds. Say "the agents call a hosted model, so this is the network today", then go to slide 4 and explain the team from the diagram.
- An "AboveCeiling" error: you set `SIM_PRICE` above 1.5. Unset it to go back to the $1.00 default.
- A transaction hangs: Hashio can be slow. Wait ten seconds before you retry, and say "testnet is a little slow today."
- The wallet is low: top up at faucet.circle.com (Hedera testnet).
