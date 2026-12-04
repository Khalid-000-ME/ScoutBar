// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Test} from "forge-std/Test.sol";
import {PailEscrow} from "../src/PailEscrow.sol";
import {MockUSDC} from "./mocks/MockUSDC.sol";
import {ReentrantToken} from "./mocks/ReentrantToken.sol";

contract PailEscrowTest is Test {
    PailEscrow escrow;
    MockUSDC usdc;

    address recipient = makeAddr("recipient");
    address judge = makeAddr("judge");
    address appellate = makeAddr("appellate");
    address treasury = makeAddr("treasury");
    address sender = makeAddr("sender");
    address stranger = makeAddr("stranger");

    uint256 constant PRICE = 500_000; // 0.50 USDC
    uint64 constant SLA = 600; // 10 minutes
    uint64 constant APPEAL_WINDOW = 1 days;
    uint256 constant APPEAL_FEE = 100_000;

    bytes32 constant BODY_HASH = keccak256("a genuine question about an HTS transfer");
    bytes32 constant REASON_HASH = keccak256("ON_TOPIC_GENUINE");
    bytes32 constant GOV_REF = keccak256("bloxchain-tx-41");

    function setUp() public {
        escrow = new PailEscrow();
        usdc = new MockUSDC();
        _setPolicy(APPEAL_WINDOW, APPEAL_FEE);

        usdc.mint(sender, 10_000_000);
        vm.prank(sender);
        usdc.approve(address(escrow), type(uint256).max);
    }

    function _setPolicy(uint64 appealWindow, uint256 appealFee) internal {
        vm.prank(recipient);
        escrow.setPolicy(
            PailEscrow.Policy({
                judge: judge,
                appellate: appellate,
                treasury: treasury,
                asset: address(usdc),
                price: PRICE,
                slaSeconds: SLA,
                appealWindow: appealWindow,
                appealFee: appealFee,
                configured: true
            })
        );
    }

    function _deposit() internal returns (uint256 id) {
        vm.prank(sender);
        id = escrow.deposit(recipient);
    }

    // ------------------------------------------------------------------ //
    // Happy paths
    // ------------------------------------------------------------------ //

    function test_RefundReturnsStakeToSender() public {
        uint256 before = usdc.balanceOf(sender);
        uint256 id = _deposit();
        assertEq(usdc.balanceOf(sender), before - PRICE, "stake not escrowed");

        vm.prank(judge);
        escrow.settle(id, true, BODY_HASH, REASON_HASH, GOV_REF);

        assertEq(usdc.balanceOf(sender), before, "stake not returned in full");
        assertEq(usdc.balanceOf(treasury), 0, "treasury took money on a refund");
        assertEq(uint8(escrow.getDeposit(id).status), uint8(PailEscrow.Status.Refunded));
        assertEq(escrow.refundCount(recipient), 1);
        assertEq(escrow.getDeposit(id).govRef, GOV_REF, "authorising governance ref not recorded");
    }

    function test_ForfeitHoldsFundsUntilAppealWindowCloses() public {
        uint256 id = _deposit();

        vm.prank(judge);
        escrow.settle(id, false, BODY_HASH, REASON_HASH, GOV_REF);

        // The verdict is final, but the money has not moved yet: an appeal has
        // to be payable out of this contract.
        assertEq(uint8(escrow.getDeposit(id).status), uint8(PailEscrow.Status.Forfeited));
        assertFalse(escrow.getDeposit(id).swept);
        assertEq(usdc.balanceOf(treasury), 0, "treasury paid before the appeal window closed");
        assertEq(escrow.forfeitCount(recipient), 1);

        vm.expectRevert(PailEscrow.AppealWindowOpen.selector);
        escrow.sweep(id);

        vm.warp(block.timestamp + APPEAL_WINDOW + 1);
        escrow.sweep(id); // permissionless
        assertEq(usdc.balanceOf(treasury), PRICE, "treasury never got the forfeit");
        assertTrue(escrow.getDeposit(id).swept);
    }

    function test_ForfeitSettlesImmediatelyWhenAppealsAreWaived() public {
        _setPolicy(0, 0);
        uint256 id = _deposit();

        vm.prank(judge);
        escrow.settle(id, false, BODY_HASH, REASON_HASH, GOV_REF);

        assertEq(usdc.balanceOf(treasury), PRICE, "treasury should settle in the same tx");
        assertTrue(escrow.getDeposit(id).swept);
    }

    function test_ExpireRefundsAfterDeadline() public {
        uint256 before = usdc.balanceOf(sender);
        uint256 id = _deposit();

        vm.warp(block.timestamp + SLA + 1);
        vm.prank(stranger); // permissionless on purpose
        escrow.expire(id);

        assertEq(usdc.balanceOf(sender), before, "silence cost the sender money");
        assertEq(escrow.refundCount(recipient), 1);
    }

    // ------------------------------------------------------------------ //
    // Authorisation and timing
    // ------------------------------------------------------------------ //

    function test_RevertWhen_ExpireBeforeDeadline() public {
        uint256 id = _deposit();
        vm.expectRevert(PailEscrow.DeadlineNotPassed.selector);
        escrow.expire(id);
    }

    function test_RevertWhen_UnauthorisedSettle() public {
        uint256 id = _deposit();
        vm.prank(stranger);
        vm.expectRevert(PailEscrow.NotJudge.selector);
        escrow.settle(id, false, BODY_HASH, REASON_HASH, GOV_REF);
    }

    function test_RevertWhen_RecipientTriesToJudgeItself() public {
        uint256 id = _deposit();
        vm.prank(recipient);
        vm.expectRevert(PailEscrow.NotJudge.selector);
        escrow.settle(id, false, BODY_HASH, REASON_HASH, GOV_REF);
    }

    function test_RevertWhen_SettleAfterDeadline() public {
        uint256 id = _deposit();
        vm.warp(block.timestamp + SLA + 1);
        vm.prank(judge);
        vm.expectRevert(PailEscrow.DeadlinePassed.selector);
        escrow.settle(id, false, BODY_HASH, REASON_HASH, GOV_REF);
    }

    function test_RevertWhen_DoubleSettle() public {
        uint256 id = _deposit();
        vm.prank(judge);
        escrow.settle(id, true, BODY_HASH, REASON_HASH, GOV_REF);

        vm.prank(judge);
        vm.expectRevert(PailEscrow.NotOpen.selector);
        escrow.settle(id, true, BODY_HASH, REASON_HASH, GOV_REF);
    }

    function test_RevertWhen_ExpireAfterSettle() public {
        uint256 id = _deposit();
        vm.prank(judge);
        escrow.settle(id, true, BODY_HASH, REASON_HASH, GOV_REF);

        vm.warp(block.timestamp + SLA + 1);
        vm.expectRevert(PailEscrow.NotOpen.selector);
        escrow.expire(id);
    }

    function test_RevertWhen_DepositToUnconfiguredRecipient() public {
        vm.prank(sender);
        vm.expectRevert(PailEscrow.NotConfigured.selector);
        escrow.deposit(stranger);
    }

    /// A settlement that does not say which message it was about is not
    /// auditable. The check moved here from `deposit` when the body hash did:
    /// the sender pays before writing anything, so they never had a real
    /// commitment to give, and callers were passing the hash of an empty string.
    function test_RevertWhen_SettlingWithoutABodyHash() public {
        uint256 id = _deposit();
        vm.prank(judge);
        vm.expectRevert(PailEscrow.EmptyBodyHash.selector);
        escrow.settle(id, true, bytes32(0), REASON_HASH, GOV_REF);
    }

    /// The point of the whole change: the hash recorded on-chain is the hash of
    /// the message that was judged, so it can be checked against the HCS verdict.
    function test_SettlementRecordsWhatWasJudged() public {
        uint256 id = _deposit();
        (, , , , , , bytes32 beforeHash, , , , ) = escrow.deposits(id);
        assertEq(beforeHash, bytes32(0), "nothing is committed at deposit time");

        vm.prank(judge);
        escrow.settle(id, true, BODY_HASH, REASON_HASH, GOV_REF);

        (, , , , , , bytes32 afterHash, , , , ) = escrow.deposits(id);
        assertEq(afterHash, BODY_HASH, "settlement names the message it judged");
    }

    // ------------------------------------------------------------------ //
    // Policy validation
    // ------------------------------------------------------------------ //

    function test_RevertWhen_PriceBelowFloor() public {
        // Read the floor before arming expectRevert: the view call would
        // otherwise be the "next call" the cheatcode is watching.
        uint256 belowFloor = escrow.MIN_PRICE() - 1;

        vm.prank(recipient);
        vm.expectRevert(PailEscrow.BelowMinPrice.selector);
        escrow.setPolicy(
            PailEscrow.Policy({
                judge: judge,
                appellate: appellate,
                treasury: treasury,
                asset: address(usdc),
                price: belowFloor,
                slaSeconds: SLA,
                appealWindow: APPEAL_WINDOW,
                appealFee: APPEAL_FEE,
                configured: true
            })
        );
    }

    /// @dev The central guarantee: the agent earns the money and cannot keep it.
    function test_RevertWhen_TreasuryIsTheJudge() public {
        vm.prank(recipient);
        vm.expectRevert(PailEscrow.TreasuryIsJudge.selector);
        escrow.setPolicy(
            PailEscrow.Policy({
                judge: judge,
                appellate: appellate,
                treasury: judge,
                asset: address(usdc),
                price: PRICE,
                slaSeconds: SLA,
                appealWindow: APPEAL_WINDOW,
                appealFee: APPEAL_FEE,
                configured: true
            })
        );
    }

    function test_RevertWhen_SlaOutOfRange() public {
        vm.startPrank(recipient);
        vm.expectRevert(PailEscrow.BadSla.selector);
        escrow.setPolicy(
            PailEscrow.Policy({
                judge: judge,
                appellate: appellate,
                treasury: treasury,
                asset: address(usdc),
                price: PRICE,
                slaSeconds: 1,
                appealWindow: APPEAL_WINDOW,
                appealFee: APPEAL_FEE,
                configured: true
            })
        );
        vm.stopPrank();
    }

    function test_OnlyRecipientSetsOwnPolicy() public {
        // A stranger's call configures the stranger's own inbox, never someone
        // else's, so there is no way to retarget another recipient's treasury.
        vm.prank(stranger);
        escrow.setPolicy(
            PailEscrow.Policy({
                judge: stranger,
                appellate: stranger,
                treasury: treasury,
                asset: address(usdc),
                price: PRICE,
                slaSeconds: SLA,
                appealWindow: 0,
                appealFee: 0,
                configured: true
            })
        );
        assertEq(escrow.getPolicy(recipient).judge, judge, "another account changed this policy");
        assertEq(escrow.getPolicy(stranger).judge, stranger);
    }

    // ------------------------------------------------------------------ //
    // Appeals
    // ------------------------------------------------------------------ //

    function test_AppealOverturnedReturnsStakeAndFeeAndRepairsCounters() public {
        uint256 before = usdc.balanceOf(sender);
        uint256 id = _deposit();

        vm.prank(judge);
        escrow.settle(id, false, BODY_HASH, REASON_HASH, GOV_REF);
        assertEq(escrow.forfeitCount(recipient), 1);

        vm.prank(sender);
        escrow.appeal(id);
        assertEq(uint8(escrow.getDeposit(id).status), uint8(PailEscrow.Status.Appealed));
        assertEq(usdc.balanceOf(sender), before - PRICE - APPEAL_FEE, "appeal fee not taken");

        vm.prank(appellate);
        escrow.resolveAppeal(id, true, keccak256("APPEAL_OVERTURNED"));

        assertEq(usdc.balanceOf(sender), before, "being right should cost nothing");
        assertEq(escrow.forfeitCount(recipient), 0, "forfeit counter not repaired");
        assertEq(escrow.refundCount(recipient), 1, "refund counter not credited");
        assertEq(escrow.refundRateBps(recipient), 10_000);
    }

    function test_AppealUpheldSendsStakeAndFeeToTreasury() public {
        uint256 id = _deposit();

        vm.prank(judge);
        escrow.settle(id, false, BODY_HASH, REASON_HASH, GOV_REF);

        vm.prank(sender);
        escrow.appeal(id);

        vm.prank(appellate);
        escrow.resolveAppeal(id, false, keccak256("MASS_TEMPLATED"));

        assertEq(usdc.balanceOf(treasury), PRICE + APPEAL_FEE);
        assertEq(escrow.forfeitCount(recipient), 1);
    }

    function test_RevertWhen_AppealOutsideWindow() public {
        uint256 id = _deposit();
        vm.prank(judge);
        escrow.settle(id, false, BODY_HASH, REASON_HASH, GOV_REF);

        vm.warp(block.timestamp + APPEAL_WINDOW + 2);
        vm.prank(sender);
        vm.expectRevert(PailEscrow.AppealWindowClosed.selector);
        escrow.appeal(id);
    }

    function test_RevertWhen_AppealAfterSweep() public {
        uint256 id = _deposit();
        vm.prank(judge);
        escrow.settle(id, false, BODY_HASH, REASON_HASH, GOV_REF);

        vm.warp(block.timestamp + APPEAL_WINDOW + 1);
        escrow.sweep(id);

        vm.prank(sender);
        vm.expectRevert(PailEscrow.AlreadySwept.selector);
        escrow.appeal(id);
    }

    function test_RevertWhen_NonSenderAppeals() public {
        uint256 id = _deposit();
        vm.prank(judge);
        escrow.settle(id, false, BODY_HASH, REASON_HASH, GOV_REF);

        vm.prank(stranger);
        vm.expectRevert(PailEscrow.NotSender.selector);
        escrow.appeal(id);
    }

    function test_RevertWhen_UnauthorisedResolveAppeal() public {
        uint256 id = _deposit();
        vm.prank(judge);
        escrow.settle(id, false, BODY_HASH, REASON_HASH, GOV_REF);
        vm.prank(sender);
        escrow.appeal(id);

        vm.prank(judge); // the first judge is not the appellate judge
        vm.expectRevert(PailEscrow.NotAppellate.selector);
        escrow.resolveAppeal(id, true, REASON_HASH);
    }

    function test_RevertWhen_DoubleSweep() public {
        uint256 id = _deposit();
        vm.prank(judge);
        escrow.settle(id, false, BODY_HASH, REASON_HASH, GOV_REF);
        vm.warp(block.timestamp + APPEAL_WINDOW + 1);
        escrow.sweep(id);

        vm.expectRevert(PailEscrow.AlreadySwept.selector);
        escrow.sweep(id);
    }

    // ------------------------------------------------------------------ //
    // Token behaviour
    // ------------------------------------------------------------------ //

    /// @dev An HTS transfer that answers `false` must not leave a deposit marked
    /// settled while the money sat still.
    function test_RevertWhen_TokenFailsSilently() public {
        uint256 id = _deposit();
        usdc.setFailSilently(true);

        vm.prank(judge);
        vm.expectRevert(PailEscrow.TransferFailed.selector);
        escrow.settle(id, true, BODY_HASH, REASON_HASH, GOV_REF);

        assertEq(uint8(escrow.getDeposit(id).status), uint8(PailEscrow.Status.Open), "status moved without payment");
    }

    function test_RevertWhen_DepositWithoutAllowance() public {
        usdc.mint(stranger, PRICE);
        vm.prank(stranger);
        vm.expectRevert(PailEscrow.TransferFailed.selector);
        escrow.deposit(recipient);
    }

    function test_ReentrancyProbeOnExpire() public {
        ReentrantToken evil = new ReentrantToken();
        address evilRecipient = makeAddr("evilRecipient");

        vm.prank(evilRecipient);
        escrow.setPolicy(
            PailEscrow.Policy({
                judge: judge,
                appellate: appellate,
                treasury: treasury,
                asset: address(evil),
                price: PRICE,
                slaSeconds: SLA,
                appealWindow: 0,
                appealFee: 0,
                configured: true
            })
        );

        evil.mint(sender, PRICE * 4);
        vm.prank(sender);
        evil.approve(address(escrow), type(uint256).max);
        vm.prank(sender);
        uint256 id = escrow.deposit(evilRecipient);

        evil.configure(address(escrow), id);
        evil.arm(true);

        vm.warp(block.timestamp + SLA + 1);
        vm.expectRevert(); // the nested expire() trips the guard and reverts the whole call
        escrow.expire(id);

        // Nothing settled, so the deposit is still claimable exactly once.
        assertEq(uint8(escrow.getDeposit(id).status), uint8(PailEscrow.Status.Open));
    }

    // ------------------------------------------------------------------ //
    // Accounting
    // ------------------------------------------------------------------ //

    function test_RefundRateTracksMixedOutcomes() public {
        _setPolicy(0, 0); // waive appeals so forfeits settle immediately
        for (uint256 i = 0; i < 3; i++) {
            uint256 id = _deposit();
            vm.prank(judge);
            escrow.settle(id, true, BODY_HASH, REASON_HASH, GOV_REF);
        }
        uint256 forfeitId = _deposit();
        vm.prank(judge);
        escrow.settle(forfeitId, false, BODY_HASH, REASON_HASH, GOV_REF);

        assertEq(escrow.refundCount(recipient), 3);
        assertEq(escrow.forfeitCount(recipient), 1);
        assertEq(escrow.refundRateBps(recipient), 7_500);
    }

    function test_RefundRateIsZeroBeforeAnyVerdict() public view {
        assertEq(escrow.refundRateBps(recipient), 0);
    }

    function test_IdsStartAtOneAndIncrement() public {
        assertEq(escrow.nextId(), 1);
        assertEq(_deposit(), 1);
        assertEq(_deposit(), 2);
    }

    function testFuzz_RefundAlwaysReturnsExactStake(uint256 price) public {
        price = bound(price, escrow.MIN_PRICE(), 1_000_000_000);
        vm.prank(recipient);
        escrow.setPolicy(
            PailEscrow.Policy({
                judge: judge,
                appellate: appellate,
                treasury: treasury,
                asset: address(usdc),
                price: price,
                slaSeconds: SLA,
                appealWindow: 0,
                appealFee: 0,
                configured: true
            })
        );
        usdc.mint(sender, price);
        uint256 before = usdc.balanceOf(sender);

        vm.prank(sender);
        uint256 id = escrow.deposit(recipient);
        vm.prank(judge);
        escrow.settle(id, true, BODY_HASH, REASON_HASH, GOV_REF);

        assertEq(usdc.balanceOf(sender), before);
    }
}
