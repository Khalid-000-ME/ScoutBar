// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Script} from "forge-std/Script.sol";
import {console} from "forge-std/console.sol";
import {IERC20} from "../src/interfaces/IERC20.sol";
import {PromoDeal} from "../src/PromoDeal.sol";
import {TestUSDC} from "../src/TestUSDC.sol";

/// @notice Deploys the deal escrow, and on a test network the token it settles in.
/// @dev Every address comes from the environment and none of them has a
/// fallback. A deploy that silently picks a default for the business's Account
/// is a deploy that puts somebody else's money in the approval path.
///
/// `USDC_ADDRESS` is the one exception, and only in one direction: left unset,
/// the script deploys a faucet token and says so loudly. That is correct on a
/// test network and impossible to do by accident on a real one, because on a
/// real one you already have an address to pass.
contract Deploy is Script {
    function run() external {
        address business = vm.envAddress("BLOXCHAIN_ACCOUNT");
        address treasury = vm.envAddress("BUSINESS_TREASURY");
        address agent = vm.envAddress("AGENT_EVM_ADDRESS");
        address feeRecipient = vm.envOr("FEE_RECIPIENT", agent);
        address usdc = vm.envOr("USDC_ADDRESS", address(0));

        vm.startBroadcast();

        bool faucet = usdc == address(0);
        if (faucet) {
            TestUSDC token = new TestUSDC();
            usdc = address(token);
            // A thousand dollars to the treasury, so the first deal can be
            // escrowed in the same session as the deploy.
            token.mint(treasury, 1_000_000_000);
        }

        PromoDeal escrow = new PromoDeal(business, treasury, feeRecipient, agent, IERC20(usdc));

        vm.stopBroadcast();

        console.log("chainId      ", block.chainid);
        console.log("PromoDeal    ", address(escrow));
        console.log("USDC         ", usdc);
        if (faucet) console.log("  ^ FAUCET TOKEN - test networks only, balances here mean nothing");
        console.log("business     ", business);
        console.log("treasury     ", treasury);
        console.log("agent        ", agent);
        console.log("feeRecipient ", feeRecipient);
    }
}
