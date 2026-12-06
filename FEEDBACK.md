# Feedback for Bloxchain

From building Scout Bar's approval step on a Bloxchain governed Account, with `@bloxchain/sdk` 2.0.2, `@bloxchain/contracts` 2.0.0 and catalog `createx-v1.1.0` on Sepolia.

## What we built

Scout Bar's agents negotiate promo deals with creators. No deal is paid until the business approves it. Bloxchain is that approval:

- **The account.** The business owns a BasicAccount on Sepolia ([`0x078457635500f58C7978a4CBF24C6df2b2d4f269`](https://sepolia.etherscan.io/address/0x078457635500f58C7978a4CBF24C6df2b2d4f269)). The agent's key is the broadcaster, and recovery is a third key.
- **The permissions.** The owner role holds `SIGN_META_REQUEST_AND_APPROVE` on `transfer(address,uint256)`. The broadcaster holds only `EXECUTE_META_REQUEST_AND_APPROVE`. WETH is the only allowlisted target.
- **Approving a deal.** Each approval is a one-signature governed request. The business signs it, the agent broadcasts it, and the Account executes it: a 1-wei WETH transfer that serves as the on-chain receipt of the approval. The app sends `approve` to the escrow on Hedera only after the request reads `COMPLETED` ([`web/lib/bloxchain.ts`](web/lib/bloxchain.ts), [`web/app/api/live/[action]/route.ts`](web/app/api/live/%5Baction%5D/route.ts)).
- **The agent can't approve its own deal.** A request the agent signs for itself is refused with `SignerNotAuthorized`. That refusal is the property this product needs.

| Step | Transaction |
|---|---|
| Mint BasicAccount | [`0x50e16958…7a63f8`](https://sepolia.etherscan.io/tx/0x50e169581638dd62e821fd70c687484b62099d42ee2892ccdf7d79e40b7a63f8) |
| Allowlist WETH (guard config batch) | [`0xea16b1b7…d5ac8c`](https://sepolia.etherscan.io/tx/0xea16b1b7b9b92d1338a5e881e16b5e887b06e695841512e33a4c09d700d5ac8c) |
| Grant owner SIGN, broadcaster EXECUTE (role config batch) | [`0xd65efbdf…339747`](https://sepolia.etherscan.io/tx/0xd65efbdf45ad1f1986471f3dec4fdebfaafc88543bc441c4be8deb9091339747) |
| A business-signed approval, `COMPLETED` | [`0x0d14e890…dd8c7`](https://sepolia.etherscan.io/tx/0x0d14e89098913d7ac1d19761cdb351454d1394576274c1472ebdc0464e1dd8c7) |
| An approval from the app, followed by the Hedera `approve` | [`0x5ba1afe4…f2805`](https://sepolia.etherscan.io/tx/0x5ba1afe4876bbb879101915b62248780980fc8e815a5b2ec3f47ae6c669f2805) |

The setup is one script, [`scripts/bloxchain-setup.mjs`](scripts/bloxchain-setup.mjs), and it follows the "first governed action" guide step for step.

## What worked well

- **The safety model is the right one for agents.** The agent can be the broadcaster without being able to authorise anything. Separating `SIGN` from `EXECUTE` gave us "the agent cannot approve its own deal" without writing any access control of our own.
- **A fresh account refuses everything.** Starting closed made it easy to reason about what we had opened, and why.
- **`explainError` is excellent.** It turned a refused request into `SignerNotAuthorized: Signer 0x… is not authorized` instead of raw revert bytes.
- **`waitForTransactionAndAssertInner` and `readInnerOutcomes`.** The docs warn that a mined transaction isn't necessarily a successful one. Having the inner status as a first-class check stopped us trusting a receipt that only said the outer call ran.
- **The official catalog.** `resolveOfficialNetwork` and `getOfficialBasicMint` meant no hand-copied addresses, and the per-network `gas.BasicFactory` overlay made the mint work first time.
- **The guide is accurate.** Every identifier in "first governed action" exists in the 2.0.2 package with the signature the guide shows.

## Friction, with suggestions

1. **`GAS_ENVELOPE` is too low on Sepolia for the meta-transaction paths.**
   - The guard config batch ran out of gas at the envelope's 1,000,000 (970,273 used, [`0x6fa6cb36…`](https://sepolia.etherscan.io/tx/0x6fa6cb36f02dad301fd3c5bd5cee6ff6cb47c8c67985a633e9ac9fb0024f9acb)).
   - A request-and-approve with a 1,500,000 outer limit also ran out (1,454,587 used, [`0xddcfcddf…`](https://sepolia.etherscan.io/tx/0xddcfcddfc3c394a274faaaf4d3f63126ded7f81cceeab5b8406e0f8cfff85e10)).
   - Both failed as a bare `reverted` with no reason. We only found the cause by comparing gas used against the limit.
   - *Suggestion:* give the batch and request-and-approve paths the same per-network overlay `BasicFactory` already has in `official-deployed-addresses.json`. And when a meta-transaction reverts having used nearly all its gas, have `explainError` name out-of-gas as the likely cause.
2. **There's no Hedera deployment.** Our escrow lives on Hedera (chain 296), because small deals need near-zero fees. Bloxchain is on Sepolia, so the approval and the money sit on two chains, joined by the app's ordering: Hedera `approve` only after `COMPLETED`.
   - *Suggestion:* an official deployment on Hedera's EVM (296 and 295) would let the governed Account call the escrow directly.
3. **There's no way to approve without moving value.** We wanted the governed action to be the approval itself. The documented one-signature path is an ERC-20 transfer, so the Account sends 1 wei of WETH as the approval's receipt.
   - *Suggestion:* a documented attestation or no-op operation type, or an example of an allowlisted call carrying a payload such as a deal key, would fit review-before-settle flows better.
4. **Native transfers aren't documented.**
   - `EngineBlox.NATIVE_TRANSFER_SELECTOR` and `NATIVE_TRANSFER_OPERATION` exist in the SDK, but no guide shows the target, value and execution parameters for a one-signature native transfer, or what has to be allowlisted.
   - The `executeWithTimeLock` example in "SDK core patterns" pairs `NATIVE_TRANSFER_OPERATION` with the ERC-20 selector `0xa9059cbb`. That looks like a mix-up.
5. **The timelock default isn't stated.**
   - The guide passes `timeLockPeriodSec: 86_400n` and says BasicAccount accepts one to 90 days, but no default is given.
   - A sentence on the trade-off would help: delayed release waits for the timelock; signed approval and one signature don't.
6. **Names differ outside the official docs.** A community repository uses `createSignedMetaTransactionForNew` where the official docs use `createUnsignedMetaTransactionForNew` with `signMetaTransactionWithWallet`. A short note in the release notes on renamed methods between majors would save integrators some confusion.
7. **The npm page refuses automated fetches.** The `@bloxchain/sdk` page on npmjs.com returned 403 to our tooling. The README and releases on docs.bloxchain.app covered what we needed, so linking those as the canonical reference from the package page would help.

## In one line

The permission model did exactly what an agent product needs: the agent runs the transaction, the business authorises it, and the chain refuses anything else. The rough edges were gas defaults and documentation gaps, not the design.
