# Demo script (about 4 minutes)

Spoken lines are in quotes. Actions are in brackets. Say each line, then do the action.

## Before you start (not on stage)

- Start the app with `npm run dev`. Check the business wallet holds at least 3.5 USDC.
- Open three tabs: `/deck`, `/campaigns/new` and `/runs`. Have a terminal open at the repo root.
- Do not run any simulation before the demo, because each one spends testnet USDC. `sim:deal` and `sim:guards` together cost about 1.73 USDC.
- Press F on `/deck` for full screen. Press H to hide the controls.

All demo amounts are small on purpose: a price of $1.00 under a $1.50 ceiling. A deal costs $1.15, which is the price plus the 15% fee.

## 1. The problem (deck, slides 1 to 3, about 60 seconds)

[Title slide] "This is Scout Bar. Brand promos priced in cost-per-signup. The agent negotiates, and you approve the payment in USDC."

[Waste slide] "Here is the problem. A brand pays four thousand dollars for one sponsored post. The creator has 214,000 followers, and only 856 people saw it. Three signed up. That is $1,333 a signup, and the money was gone the moment it was sent."

[Brief slide] "So we start with a different question: what is one customer worth to you? You keep 60% of that value. The other 40% is the most the agent will ever pay."

## 2. The product (about 60 seconds)

[Compare slide] "A small creator with a focused audience is worth about four times a big account. The agent finds them, scores their fit, and sets a price ceiling before it sends a single message."

[Open `/campaigns/new`] "This is how a business starts. You describe what you sell and what a customer is worth, in plain words."

[Type: `We sell a Postgres backup tool, a trial signup is worth twelve bucks, budget 90`] "A model reads that and fills in the brief. Even 'twelve bucks' works. The arithmetic that sets the ceiling is plain code, so the model can never talk its way into a higher price."

[Point at the brief card] "Here is the brief. The most we will pay per signup is already fixed."

## 3. The proof, live on chain (about 90 seconds)

[Open `/runs` on screen, with a terminal beside it] "Now I will run a real deal. This is Hedera testnet, real USDC and a real contract. Nothing is mocked. Watch this page while I run one command."

[In the terminal, run `npm run sim:deal`. Each step appears on `/runs` within a few seconds. Talk over it using the lines below.]

1. Quote: "The agent quotes one dollar. Its ceiling is a dollar fifty, and that ceiling is written into the contract."
2. Approve: "Only the business can approve. If the agent tries it, the contract rejects it."
3. Escrow: "My USDC leaves the treasury and sits in the contract: one dollar fifteen, the price plus the 15% fee. The creator has not been paid yet."
4. Mark delivered: "The agent records the post's hash on chain. No money moves."
5. Settle: "Anyone can press this once the post is delivered. The creator receives exactly one dollar, and the fee goes in the same transaction."

[Click a HashScan link on `/runs`] "Here is the transaction, public and checkable."

## 4. What the contract refuses (about 30 seconds, optional)

[In the terminal, run `npm run sim:guards`. It costs 0.58 USDC.] "Now the failures. A quote above the ceiling is refused. Escrow before approval is refused. A payout before the post is delivered is refused. A deal cannot be paid twice. The rules are enforced by the contract, not by trusting us."

## 5. Close (deck, last slide)

[Last slide] "Pay for customers, not followers. The ceiling is set before the first message, you approve every deal, and the money moves only when the post is verified. That is Scout Bar."

## If something goes wrong

- An "AboveCeiling" error: you set `SIM_PRICE` above 1.5. Unset it to go back to the $1.00 default.
- A transaction hangs: Hashio can be slow. Wait ten seconds before you retry, and say "testnet is a little slow today."
- The wallet is low: top up at faucet.circle.com (Hedera testnet).
