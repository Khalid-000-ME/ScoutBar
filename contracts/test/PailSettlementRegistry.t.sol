// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Test} from "forge-std/Test.sol";
import {PailSettlementRegistry} from "../src/PailSettlementRegistry.sol";

contract PailSettlementRegistryTest is Test {
    PailSettlementRegistry registry;

    address governedAccount = makeAddr("bloxchainAccount");
    address escrowOnHedera = makeAddr("escrow");
    address agent = makeAddr("gatekeeperAgent");
    uint256 constant HEDERA_TESTNET = 296;

    bytes32 constant SETTLEMENT_ID = keccak256("settlement-1");
    bytes32 constant REASON_HASH = keccak256("MASS_TEMPLATED");

    function setUp() public {
        registry = new PailSettlementRegistry(governedAccount, escrowOnHedera, HEDERA_TESTNET);
    }

    function test_GovernedAccountCanAuthorize() public {
        vm.prank(governedAccount);
        registry.authorizeVerdict(SETTLEMENT_ID, 41, false, 500_000, REASON_HASH);

        PailSettlementRegistry.Authorization memory a = registry.getAuthorization(SETTLEMENT_ID);
        assertTrue(a.exists);
        assertEq(a.escrowId, 41);
        assertFalse(a.refund);
        assertEq(a.amount, 500_000);
        assertEq(registry.authorizedCount(), 1);
    }

    /// @dev The whole point: the agent proposes, it does not authorise. A verdict
    /// the governed Account never approved can never be settled on Hedera,
    /// because the relayer has nothing to act on.
    function test_RevertWhen_AgentAuthorizesDirectly() public {
        vm.prank(agent);
        vm.expectRevert(PailSettlementRegistry.NotGovernedAccount.selector);
        registry.authorizeVerdict(SETTLEMENT_ID, 41, false, 500_000, REASON_HASH);

        assertFalse(registry.isAuthorized(SETTLEMENT_ID));
    }

    function test_RevertWhen_Replayed() public {
        vm.startPrank(governedAccount);
        registry.authorizeVerdict(SETTLEMENT_ID, 41, false, 500_000, REASON_HASH);

        vm.expectRevert(PailSettlementRegistry.AlreadyAuthorized.selector);
        registry.authorizeVerdict(SETTLEMENT_ID, 41, false, 500_000, REASON_HASH);
        vm.stopPrank();
    }

    function test_RevertWhen_SettlementIdEmpty() public {
        vm.prank(governedAccount);
        vm.expectRevert(PailSettlementRegistry.EmptySettlementId.selector);
        registry.authorizeVerdict(bytes32(0), 41, false, 500_000, REASON_HASH);
    }

    function test_AuthorizationCarriesTheTargetChainAndEscrow() public {
        vm.prank(governedAccount);
        vm.expectEmit(true, true, false, true, address(registry));
        emit PailSettlementRegistry.VerdictAuthorized(
            SETTLEMENT_ID, 41, true, 500_000, REASON_HASH, HEDERA_TESTNET, escrowOnHedera
        );
        registry.authorizeVerdict(SETTLEMENT_ID, 41, true, 500_000, REASON_HASH);
    }

    function test_RevertWhen_ConstructedWithZeroGovernedAccount() public {
        vm.expectRevert(PailSettlementRegistry.ZeroAddress.selector);
        new PailSettlementRegistry(address(0), escrowOnHedera, HEDERA_TESTNET);
    }
}
