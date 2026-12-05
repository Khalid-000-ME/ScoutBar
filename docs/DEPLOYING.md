# Deploying

The escrow is one contract with no proxy, no upgrade path and no owner who can
drain it. Deploying it is three commands. Reading this first is worth the four
minutes, because two of the four addresses you pass in are roles that cannot be
changed afterwards.

## What you need

A funded account on a test network, and nothing else. Hedera testnet gives
10,000 test HBAR free at [portal.hedera.com](https://portal.hedera.com); take
the **ECDSA** key, not the ED25519 one, because only ECDSA has an EVM address.

Use a key that has never held anything of value. The key below can move
whatever the treasury has approved.

## The four roles

They are set in the constructor and three of them are immutable for the life of
the contract. On a test network they can all be one address you control; in
production three of them are different people.

| Role | What it may do | Changeable |
|---|---|---|
| `BLOXCHAIN_ACCOUNT` | Approve a deal, reject one. **Nothing else can approve.** | no |
| `BUSINESS_TREASURY` | Fund an escrow. Receives every refund. | no |
| `AGENT_EVM_ADDRESS` | Quote a deal, mark a post delivered. **Cannot move money.** | yes, by the business |
| `FEE_RECIPIENT` | Receive the commission. | no |

The agent is the only rotatable one, which is the right way round: it is the
key most likely to be compromised and the one that can do least.

## Deploy

```sh
cd contracts
cp .env.example .env     # then fill it in; .env is gitignored
source .env

forge script script/Deploy.s.sol:Deploy \
  --rpc-url "$HEDERA_TESTNET_RPC" \
  --private-key "$PRIVATE_KEY" \
  --broadcast

node script/record.mjs 296
```

`record.mjs` reads Foundry's broadcast file and writes
`deployments/296.json`. That file is what the site's **On chain** page reads,
so an address appears there only because a transaction was sent.

### The token

There is no mock token and no default. The escrow settles in real USDC or it
does not deploy.

On Hedera testnet that is Circle's own test token, **0.0.429274**, whose EVM
facade is `0x0000000000000000000000000000000000068cda`.

Two things follow from it being a real HTS token rather than an ERC-20, and
neither is optional:

**Association.** On Hedera a token is a ledger entity, not a contract, and an
account cannot receive one it has not been associated with. Every party needs
it once — the treasury, the fee recipient, the creator — and the escrow
contract associates itself during the deploy. For an account:

```sh
node contracts/script/associate.mjs 0.0.<account> PRIVATE_KEY
```

**A faucet with a human in it.** Get test USDC from
[faucet.circle.com](https://faucet.circle.com), choosing Hedera Testnet. The
receiving account must already be associated. There is no API for this; it
needs a browser.

## Prove it works

Against a local node first — it costs nothing and it is the same code path:

```sh
anvil &
./script/lifecycle.sh
```

It quotes a deal, fails to approve it as the agent, approves it as the
business, escrows, delivers, settles, and then checks four balances:

```
creator         68000000   (the price)
scout fee       10200000   (15%)
still escrowed  0
treasury left   921800000
```

Against the testnet, pass the RPC and the keys:

```sh
RPC="$HEDERA_TESTNET_RPC" PK="$PRIVATE_KEY" \
BUSINESS_PK=... TREASURY_PK=... AGENT_PK=... ./script/lifecycle.sh
```

## What is deliberately not here

No upgrade proxy. No pause switch. No owner withdrawal. A deal that is not
settled goes exactly one of two ways: it is delivered and settles, or it
expires and refunds to the treasury, and `expire` is permissionless so the
refund does not depend on anyone noticing. The contract has no path that sends
money anywhere else, which is the only version of "your funds are safe" worth
writing down.

## The live demo page

`/live` drives the deployed contracts from the browser. Five buttons, five
real transactions, and the figures under them are read back from the chain
after every step rather than tracked in the page.

It needs `web/.env.local`, which is gitignored:

```
HEDERA_RPC=https://testnet.hashio.io/api
PROMODEAL_ADDRESS=0x...
USDC_ADDRESS=0x...
CREATOR_PAYOUT=0x...
BUSINESS_PK=0x...      # signs approve and escrow
AGENT_PK=0x...         # signs quote and markDelivered
```

Both keys sit on the server and never reach the browser, and that is a
property of the demo rather than of the design: in production the business
approves from an account it controls and this server holds only the agent
key, which by the contract's own rules cannot move money. The two wallet
clients are kept separate in `web/lib/chain.ts` so that distinction stays in
the code.

Each run uses a fresh deal key, so the demo can be run twice in a row without
colliding with itself. "Start a fresh deal" generates a new one.
