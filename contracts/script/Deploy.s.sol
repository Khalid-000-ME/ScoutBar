// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Script, console} from "forge-std/Script.sol";
import {PailEscrow} from "../src/PailEscrow.sol";

/// @notice Deploys the escrow and configures the demo group's inbox.
/// @dev Run against Hedera testnet (296) first and mainnet (295) for the single
/// real-value transaction. The addresses printed here are the ones that go in
/// the README's proof table, so they are logged rather than left in broadcast
/// output a judge would have to dig for.
contract Deploy is Script {
    function run() external {
        uint256 deployerKey = vm.envUint("HEDERA_DEPLOYER_KEY");

        address usdc = vm.envAddress("USDC_ADDRESS");
        address judge = vm.envAddress("SETTLEMENT_RELAYER_ADDRESS");
        address appellate = vm.envAddress("APPEAL_AGENT_ADDRESS");
        address treasury = vm.envAddress("GROUP_TREASURY_ADDRESS");
        uint256 price = vm.envOr("GROUP_STAKE_MINOR", uint256(500_000));
        uint64 sla = uint64(vm.envOr("GROUP_SLA_SECONDS", uint256(600)));
        uint64 appealWindow = uint64(vm.envOr("GROUP_APPEAL_WINDOW", uint256(1 hours)));
        uint256 appealFee = vm.envOr("GROUP_APPEAL_FEE_MINOR", uint256(100_000));

        vm.startBroadcast(deployerKey);

        PailEscrow escrow = new PailEscrow();

        escrow.setPolicy(
            PailEscrow.Policy({
                judge: judge,
                appellate: appellate,
                treasury: treasury,
                asset: usdc,
                price: price,
                slaSeconds: sla,
                appealWindow: appealWindow,
                appealFee: appealFee,
                configured: true
            })
        );

        vm.stopBroadcast();

        console.log("PailEscrow", address(escrow));
        console.log("recipient (deployer)", vm.addr(deployerKey));
        console.log("asset", usdc);
        console.log("judge (settlement relayer)", judge);
        console.log("treasury", treasury);
        console.log("stake (minor units)", price);
    }
}
