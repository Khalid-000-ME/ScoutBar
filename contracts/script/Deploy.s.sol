// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Script} from "forge-std/Script.sol";
import {console} from "forge-std/console.sol";
import {BackerNote} from "../src/BackerNote.sol";

/// @notice Deploys the note register.
/// @dev Every address comes from the environment and none of them has a
/// fallback. A deploy that silently picks a default for the treasury is a deploy
/// that puts the float somewhere nobody chose.
contract Deploy is Script {
    function run() external {
        address treasury = vm.envAddress("BLOXCHAIN_ACCOUNT");
        address agent = vm.envAddress("AGENT_EVM_ADDRESS");
        address usdc = vm.envAddress("USDC_ADDRESS");

        vm.startBroadcast();
        BackerNote note = new BackerNote(treasury, agent, usdc);
        vm.stopBroadcast();

        console.log("BackerNote:", address(note));
        console.log("  treasury:", treasury);
        console.log("     agent:", agent);
        console.log("      USDC:", usdc);
    }
}
