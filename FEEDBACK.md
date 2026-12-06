# Feedback for Bloxchain

From building Scout Bar's approval step on a Bloxchain governed Account, with `@bloxchain/sdk` 2.0.2, `@bloxchain/contracts` 2.0.0 and catalog `createx-v1.1.0` on Sepolia.

## What we built

Scout Bar's agents negotiate promo deals with creators. No deal is paid until the business approves it, and that approval runs on a Bloxchain governed Account.

- **The account.** A BasicAccount on Sepolia ([`0xa6352F8a341A750CaCCB39345B0CF3d13c471dd3`](https://sepolia.etherscan.io/address/0xa6352F8a341A750CaCCB39345B0CF3d13c471dd3)), minted with `BasicFactory.cloneBlox`.
- **Three actors, and the agent holds no key on the Account.** The owner is the business. The broadcaster is a dedicated relay key. Recovery is a third key. The agent only drafts requests, so nothing it signs can execute. We followed the "For AI agents" guidance that an agent should never hold Owner, Broadcaster or Recovery.
- **The permissions.** The owner holds `SIGN_META_REQUEST_AND_APPROVE` and the broadcaster `EXECUTE_META_REQUEST_AND_APPROVE`, both on `transfer(address,uint256)`. WETH is the only allowlisted target.
- **Approving a deal.** Each approval is a one-signature governed request: the agent drafts it, the business signs it, and the relay submits it. The Account executes a 1-wei WETH transfer that serves as the approval's on-chain receipt. The app sends `approve` to the escrow on Hedera only after the request reads `COMPLETED`.
- **A portable file for every approval.** Each signed approval is also written as a `.bloxmeta.json` (`bloxchain/portable-signed-meta-tx`, version 1), so a person could import it in bloxchain.app and broadcast it instead of the relay.

| Step | Transaction |
|---|---|
| Mint BasicAccount | [`0x779f3774…841028`](https://sepolia.etherscan.io/tx/0x779f37742ab486f256d9659e366e2e2be3cc39caaf66df443aef9466b2841028) |
| Allowlist WETH (guard config batch) | [`0x0b93054c…7c2b9f`](https://sepolia.etherscan.io/tx/0x0b93054c1535f02e3f8e65db6389710d8deb92bdd1894cf91dd6a5ab807c2b9f) |
| Grant owner SIGN, broadcaster EXECUTE (role config batch) | [`0x35f239ce…1b8b9d`](https://sepolia.etherscan.io/tx/0x35f239ce8d5ca082102eeaaf3a77f0e9e911bf6de570aec3dfeae367de1b8b9d) |
| **Allowed:** business-signed, relay-submitted, `COMPLETED` | [`0xc197f7ca…cfd180`](https://sepolia.etherscan.io/tx/0xc197f7ca70fef125310cebd80db4ab57c92c16b587485f02e42bec70c5cfd180) |
| **Rejected:** agent-signed, `SignerNotAuthorized` | [`0xe8fd419d…e1f6e8`](https://sepolia.etherscan.io/tx/0xe8fd419d1eeaa6d0f2282d7504f1e4343bee771996bc2ff4609846abd0e1f6e8) |
| **Rejected:** token not allowlisted, `TargetNotWhitelisted` | [`0x999206d9…0e6d58`](https://sepolia.etherscan.io/tx/0x999206d924b4707136863210fc2bf47a8dff138f22afca8a97e98ceaf08e6d58) |
| A deal approval from the app, followed by the Hedera `approve` | [`0x879eb148…067c6bef`](https://sepolia.etherscan.io/tx/0x879eb148ff029d02d2d60269edaf8c8cb501efe79f914ed2fbf7fddf067c6bef) |

Setup is [`scripts/bloxchain-setup.mjs`](scripts/bloxchain-setup.mjs). The allowed and rejected actions are [`scripts/bloxchain-demo.mjs`](scripts/bloxchain-demo.mjs), run as `npm run blox:demo`. The app's approval is [`web/lib/bloxchain.ts`](web/lib/bloxchain.ts).

An earlier version made the agent's key the broadcaster. After reading the AI-agents guidance we moved to the layout above on a fresh Account; the first one ([`0x0784…f269`](https://sepolia.etherscan.io/address/0x078457635500f58C7978a4CBF24C6df2b2d4f269)) is retired.

## What worked well

- **The safety model is the right one for agents.** Separating `SIGN` from `EXECUTE`, and both from the agent, gave us "the agent cannot approve its own deal" without writing any access control of our own. The chain enforces it: the agent's own signature is refused with `SignerNotAuthorized`.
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

8. **No SDK helper writes `.bloxmeta.json`.** The signed-files page documents the portable format (`format`, `version`, `presentation`, `context`, `payload`), but no SDK function serialises a signed `MetaTransaction` into it, and the mapping onto `payload` isn't stated. We wrote our own.
   - *Suggestion:* an `exportPortableSignedMetaTx(signed, presentation)` helper, and its inverse, would keep agent stacks and the Platform in step.
9. **No request-only permission for an agent is documented.** The agent-assisted guide says to give an agent "the Request step only", but the only documented signing action for a new request is `SIGN_META_REQUEST_AND_APPROVE`, which also approves. We gave the agent no role and had it draft instead.
   - *Suggestion:* document the role recipe for "agent proposes, person approves" on the signed-approval path, including which `TxAction` the agent's signature needs.
10. **Showing a rejection on chain takes extra work.** The SDK's helpers simulate before sending, so a refused request fails in the client and never reaches the chain. To produce mined, reverted transactions for the demo, we encoded `requestAndApproveExecution` ourselves and sent it with a fixed gas limit.
   - *Suggestion:* a documented option to skip simulation, or a short "demonstrate a rejection" recipe, would help builders show guardrails working.

## In one line

The permission model did exactly what an agent product needs: the agent runs the transaction, the business authorises it, and the chain refuses anything else. The rough edges were gas defaults and documentation gaps, not the design.
