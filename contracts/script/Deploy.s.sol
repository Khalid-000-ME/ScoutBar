// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Script} from "forge-std/Script.sol";
import {console} from "forge-std/console.sol";
import {IERC20} from "../src/interfaces/IERC20.sol";
import {PromoDeal} from "../src/PromoDeal.sol";

/// @notice Deploys the deal escrow and associates it with the settlement token.
/// @dev Every address comes from the environment and none of them has a
/// fallback, `USDC_ADDRESS` included. There is no mock token here and no
/// default: the escrow settles in real USDC or it does not deploy.
///
/// On Hedera testnet that is Circle's own test token, 0.0.429274, whose EVM
/// facade is 0x0000000000000000000000000000000000068cda. The contract has to
/// be associated with it before it can hold a cent, so the deploy does that
/// in the same broadcast rather than leaving it as a step somebody forgets.
contract Deploy is Script {
    function run() external {
        address business = vm.envAddress("BLOXCHAIN_ACCOUNT");
        address treasury = vm.envAddress("BUSINESS_TREASURY");
        address agent = vm.envAddress("AGENT_EVM_ADDRESS");
        address feeRecipient = vm.envOr("FEE_RECIPIENT", agent);
        address usdc = vm.envAddress("USDC_ADDRESS");

        vm.startBroadcast();
        PromoDeal escrow = new PromoDeal(business, treasury, feeRecipient, agent, IERC20(usdc));
        // Without this the escrow accepts a quote and an approval and then
        // fails at the only moment that matters.
        escrow.associate();
        vm.stopBroadcast();

        console.log("chainId      ", block.chainid);
        console.log("PromoDeal    ", address(escrow));
        console.log("USDC         ", usdc);
        console.log("business     ", business);
        console.log("treasury     ", treasury);
        console.log("agent        ", agent);
        console.log("feeRecipient ", feeRecipient);
    }
}
