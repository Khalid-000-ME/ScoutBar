// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Script} from "forge-std/Script.sol";
import {console} from "forge-std/console.sol";
import {IERC20} from "../src/interfaces/IERC20.sol";
import {PromoDeal} from "../src/PromoDeal.sol";

/// @notice Deploys the deal escrow.
/// @dev Every address comes from the environment and none of them has a
/// fallback. A deploy that silently picks a default for the business's Account
/// is a deploy that puts somebody else's money in the approval path.
contract Deploy is Script {
    function run() external {
        address business = vm.envAddress("BLOXCHAIN_ACCOUNT");
        address treasury = vm.envAddress("BUSINESS_TREASURY");
        address feeRecipient = vm.envAddress("AGENT_EVM_ADDRESS");
        address agent = vm.envAddress("AGENT_EVM_ADDRESS");
        address usdc = vm.envAddress("USDC_ADDRESS");

        vm.startBroadcast();
        PromoDeal escrow = new PromoDeal(business, treasury, feeRecipient, agent, IERC20(usdc));
        vm.stopBroadcast();

        console.log("PromoDeal:", address(escrow));
        console.log("    business:", business);
        console.log("    treasury:", treasury);
        console.log("feeRecipient:", feeRecipient);
        console.log("       agent:", agent);
        console.log("        USDC:", usdc);
    }
}
