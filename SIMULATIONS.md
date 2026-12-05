# Running the simulations

The simulations drive real deals through the deployed escrow contract on
Hedera testnet, using the app's own API. Every step is a real transaction,
and every step appears in the app on the **Runs** page as it happens.

## 1. One-time setup

1. Install dependencies from the repo root:

   ```sh
   npm install
   ```

2. Make sure `web/.env.local` exists and has these keys (it is gitignored):

   ```
   HEDERA_RPC=https://testnet.hashio.io/api
   PROMODEAL_ADDRESS=0xF9f824931BDC7E30d0fF9BAd49861b55c8259D0E
   USDC_ADDRESS=0x0000000000000000000000000000000000068cda
   CREATOR_PAYOUT=<creator EVM address>
   BUSINESS_PK=<business private key>
   AGENT_PK=<agent private key>
   ```

3. Make sure the business wallet holds testnet USDC. Each settled deal costs
   its price plus the 15% fee. Get more at <https://faucet.circle.com>:
   choose **Hedera testnet** and paste the business address.

   | Command        | Spends about |
   | -------------- | ------------ |
   | `sim:deal`     | 1.15 USDC    |
   | `sim:guards`   | 0.58 USDC    |
   | `sim:campaign` | 1.73 USDC    |
   | `sim:all`      | 3.46 USDC    |

## 2. Start the app

```sh
npm run dev
```

Open <http://localhost:3000/runs> and leave it open. It refreshes every
three seconds; the **live** button at the top right pauses it.

## 3. Run a simulation

In a second terminal, from the repo root:

```sh
npm run sim:deal       # one deal: quote → approve → escrow → deliver → settle
npm run sim:guards     # five calls the contract must refuse, then a clean finish
npm run sim:campaign   # three deals at different prices
npm run sim:all        # all of the above
```

Change the price of `sim:deal` (in dollars) with `SIM_PRICE`:

```sh
SIM_PRICE=1.2 npm run sim:deal
```

If the app is not on port 3000, point the script at it with `SCOUT_URL`:

```sh
SCOUT_URL=http://localhost:3001 npm run sim:deal
```

## 4. What each one checks

**`sim:deal`** runs one deal from quote to settled, signed by the right
role at each step. Then it checks three things:

- the deal is `settled` on chain
- the creator's payout address received exactly the price
- the escrow holds nothing extra afterwards

**`sim:guards`** asks the contract to do things it must refuse, and passes
only if each one is refused:

| Attempt                               | Contract answer |
| ------------------------------------- | --------------- |
| Quote above the $1.50 ceiling        | `AboveCeiling`  |
| Escrow before the business approves   | `WrongState`    |
| Pay out before any post is delivered  | `WrongState`    |
| Pay out after escrow but before a post | `WrongState`   |
| Pay the same deal twice               | `WrongState`    |

Between those, it completes the deal normally, so the run ends `settled`.

**`sim:campaign`** settles three deals ($1.00, $1.25, $1.50), each with the
same checks as `sim:deal`.

Each script prints ✓ or ✗ per check and exits with code 0 only if every check
passed.

## 5. Check it in the app

- **Runs** (sidebar): one card per run. Green dot = transaction confirmed,
  black dot = refused as expected, red dot = something went wrong. Each hash
  opens on HashScan, Hedera's block explorer.
- **Campaigns → Tinybase, December → Dashboard**: the *On chain* card counts
  the settled deals and transactions from your runs.
- **HashScan**: the escrow contract is at
  <https://hashscan.io/testnet/contract/0xF9f824931BDC7E30d0fF9BAd49861b55c8259D0E>.

## Troubleshooting

| Message                                          | Fix |
| ------------------------------------------------ | --- |
| `The app is not reachable at http://localhost:3000` | Start the app with `npm run dev`. |
| `The app has no chain configuration`             | Fill in `web/.env.local`, then restart the app. |
| `escrow failed: …`, with any reason              | Usually the business wallet is out of testnet USDC. Use the faucet. |
| A step fails with `BUSY` or a timeout            | Hedera testnet is congested. Run it again. |

The run log lives in `web/data/runs.json` (gitignored). Empty the Runs page by
replacing that file's contents with `[]`.
