// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Test} from "forge-std/Test.sol";
import {IERC20} from "../src/interfaces/IERC20.sol";
import {PromoDeal} from "../src/PromoDeal.sol";
import {MockUSDC} from "./mocks/MockUSDC.sol";
import {ReentrantToken} from "./mocks/ReentrantToken.sol";

/// @notice Tests for the deal escrow.
/// @dev The suite is organised around the five claims in the contract's own
/// natspec rather than around its functions, because those claims are what the
/// product is sold on. Each one has at least one test that would fail loudly if
/// somebody weakened it.
contract PromoDealTest is Test {
    PromoDeal internal pd;
    MockUSDC internal usdc;

    address internal business = address(0xB1);
    address internal treasury = address(0x7A);
    address internal feeRecipient = address(0xFEE);
    address internal agent = address(0xA9);
    address internal creator = address(0xC1);
    address internal stranger = address(0x5A);

    bytes32 internal constant BRIEF = keccak256("brief-1");
    bytes32 internal constant HANDLE = keccak256("x:smallcreator");

    uint128 internal constant PRICE = 68_000_000; // $68.00
    uint128 internal constant CEILING = 73_600_000; // $73.60
    uint16 internal constant FEE_BPS = 1500;
    uint128 internal constant FEE = 10_200_000; // 15% of $68
    uint64 internal DEADLINE;

    function setUp() public {
        usdc = new MockUSDC();
        pd = new PromoDeal(business, treasury, feeRecipient, agent, IERC20(address(usdc)));
        DEADLINE = uint64(block.timestamp + 14 days);

        usdc.mint(treasury, 1_000_000_000);
        vm.prank(treasury);
        usdc.approve(address(pd), type(uint256).max);
    }

    // ------------------------------------------------------------------ //
    // Helpers
    // ------------------------------------------------------------------ //

    function _quote(uint128 price, uint128 ceiling) internal returns (bytes32 key) {
        vm.prank(agent);
        key = pd.quote(BRIEF, HANDLE, creator, price, ceiling, FEE_BPS, DEADLINE);
    }

    function _escrowed() internal returns (bytes32 key) {
        key = _quote(PRICE, CEILING);
        vm.prank(business);
        pd.approve(key);
        vm.prank(treasury);
        pd.escrow(key);
    }

    function _delivered() internal returns (bytes32 key) {
        key = _escrowed();
        vm.prank(agent);
        pd.markDelivered(key, keccak256("https://example.test/post/1"));
    }

    function _state(bytes32 key) internal view returns (PromoDeal.DealState s) {
        (,,,,,,,,,, s) = pd.deals(key);
    }

    // ------------------------------------------------------------------ //
    // Claim 1: the agent cannot sell the business a losing deal
    // ------------------------------------------------------------------ //

    function test_RevertWhen_QuotingAboveTheCeiling() public {
        vm.prank(agent);
        vm.expectRevert(
            abi.encodeWithSelector(PromoDeal.AboveCeiling.selector, CEILING + 1, CEILING)
        );
        pd.quote(BRIEF, HANDLE, creator, CEILING + 1, CEILING, FEE_BPS, DEADLINE);
    }

    function test_QuotingAtExactlyTheCeilingIsAllowed() public {
        bytes32 key = _quote(CEILING, CEILING);
        assertEq(uint8(_state(key)), uint8(PromoDeal.DealState.Quoted));
    }

    /// @dev The one that matters. Even if a quote above the ceiling somehow reached
    /// storage, the business's own approval would still refuse it - so the guard
    /// does not depend on `quote` having been the only way in.
    function test_RevertWhen_ApprovingAboveTheCeiling() public {
        bytes32 key = _quote(PRICE, CEILING);

        // Reach into storage the way a compromised agent or a future bug might,
        // and raise the price above the ceiling behind the quote's back.
        // `deals` is slot 2 (slot 0 is the reentrancy guard, slot 1 is `agent`), and
        // `priceMinor` is the low 128 bits of the struct's fourth word, packed
        // alongside `ceilingMinor`.
        bytes32 base = keccak256(abi.encode(key, uint256(2)));
        bytes32 word = bytes32(uint256(base) + 3);
        uint256 packed = uint256(vm.load(address(pd), word));
        uint256 raised = (packed & ~uint256(type(uint128).max)) | uint256(CEILING + 1);
        vm.store(address(pd), word, bytes32(raised));

        (,,, uint128 price,,,,,,,) = pd.deals(key);
        assertEq(price, CEILING + 1, "the storage poke did not land; the test proves nothing");

        vm.prank(business);
        vm.expectRevert(
            abi.encodeWithSelector(PromoDeal.AboveCeiling.selector, CEILING + 1, CEILING)
        );
        pd.approve(key);
    }

    function test_RevertWhen_FeeExceedsThePublishedRate() public {
        vm.prank(agent);
        vm.expectRevert(abi.encodeWithSelector(PromoDeal.FeeTooHigh.selector, uint16(1501)));
        pd.quote(BRIEF, HANDLE, creator, PRICE, CEILING, 1501, DEADLINE);
    }

    function test_TheFeeCapIsAConstantAndNotAParameter() public view {
        assertEq(pd.MAX_FEE_BPS(), 1500);
    }

    function test_RevertWhen_QuotingNothing() public {
        vm.prank(agent);
        vm.expectRevert(PromoDeal.ZeroPrice.selector);
        pd.quote(BRIEF, HANDLE, creator, 0, CEILING, FEE_BPS, DEADLINE);
    }

    // ------------------------------------------------------------------ //
    // Claim 2: nothing moves without the business
    // ------------------------------------------------------------------ //

    function test_RevertWhen_TheAgentApprovesItsOwnQuote() public {
        bytes32 key = _quote(PRICE, CEILING);
        vm.prank(agent);
        vm.expectRevert(PromoDeal.NotBusiness.selector);
        pd.approve(key);
    }

    function test_RevertWhen_AStrangerApproves() public {
        bytes32 key = _quote(PRICE, CEILING);
        vm.prank(stranger);
        vm.expectRevert(PromoDeal.NotBusiness.selector);
        pd.approve(key);
    }

    /// @dev There is no size below which the agent may commit on its own. A one-cent
    /// deal takes the same human approval as a thousand-dollar one.
    function test_EvenAOneCentDealNeedsTheBusiness() public {
        vm.prank(agent);
        bytes32 key = pd.quote(BRIEF, HANDLE, creator, 1, CEILING, FEE_BPS, DEADLINE);
        vm.prank(agent);
        vm.expectRevert(PromoDeal.NotBusiness.selector);
        pd.approve(key);

        vm.prank(business);
        pd.approve(key);
        assertEq(uint8(_state(key)), uint8(PromoDeal.DealState.Approved));
    }

    function test_RevertWhen_AStrangerQuotes() public {
        vm.prank(stranger);
        vm.expectRevert(PromoDeal.NotAgent.selector);
        pd.quote(BRIEF, HANDLE, creator, PRICE, CEILING, FEE_BPS, DEADLINE);
    }

    function test_RevertWhen_TheBusinessQuotesForItself() public {
        vm.prank(business);
        vm.expectRevert(PromoDeal.NotAgent.selector);
        pd.quote(BRIEF, HANDLE, creator, PRICE, CEILING, FEE_BPS, DEADLINE);
    }

    function test_RevertWhen_QuotingTheSameCreatorTwiceOnOneBrief() public {
        _quote(PRICE, CEILING);
        vm.prank(agent);
        vm.expectRevert(PromoDeal.DealExists.selector);
        pd.quote(BRIEF, HANDLE, creator, PRICE - 1, CEILING, FEE_BPS, DEADLINE);
    }

    function test_OnlyTheBusinessRotatesTheAgentKey() public {
        vm.prank(agent);
        vm.expectRevert(PromoDeal.NotBusiness.selector);
        pd.setAgent(stranger);

        vm.prank(business);
        pd.setAgent(address(0xA10));
        assertEq(pd.agent(), address(0xA10));

        vm.prank(agent);
        vm.expectRevert(PromoDeal.NotAgent.selector);
        pd.quote(BRIEF, HANDLE, creator, PRICE, CEILING, FEE_BPS, DEADLINE);
    }

    // ------------------------------------------------------------------ //
    // Claim 3: no creator is paid before the post exists
    // ------------------------------------------------------------------ //

    function test_NoPathPaysTheCreatorBeforeDelivery() public {
        bytes32 key = _quote(PRICE, CEILING);
        assertEq(usdc.balanceOf(creator), 0);

        vm.prank(stranger);
        vm.expectRevert(
            abi.encodeWithSelector(
                PromoDeal.WrongState.selector,
                PromoDeal.DealState.Quoted,
                PromoDeal.DealState.Delivered
            )
        );
        pd.settle(key);

        vm.prank(business);
        pd.approve(key);
        vm.prank(stranger);
        vm.expectRevert(
            abi.encodeWithSelector(
                PromoDeal.WrongState.selector,
                PromoDeal.DealState.Approved,
                PromoDeal.DealState.Delivered
            )
        );
        pd.settle(key);

        vm.prank(treasury);
        pd.escrow(key);
        vm.prank(stranger);
        vm.expectRevert(
            abi.encodeWithSelector(
                PromoDeal.WrongState.selector,
                PromoDeal.DealState.Escrowed,
                PromoDeal.DealState.Delivered
            )
        );
        pd.settle(key);

        assertEq(usdc.balanceOf(creator), 0, "the creator was paid before posting");
    }

    function test_RevertWhen_TheCreatorMarksTheirOwnDelivery() public {
        bytes32 key = _escrowed();
        vm.prank(creator);
        vm.expectRevert(PromoDeal.NotAgent.selector);
        pd.markDelivered(key, keccak256("anything"));
    }

    function test_RevertWhen_MarkingDeliveryWithNoDeliverable() public {
        bytes32 key = _escrowed();
        vm.prank(agent);
        vm.expectRevert(PromoDeal.NoDeliverable.selector);
        pd.markDelivered(key, bytes32(0));
    }

    function test_SettlementPaysTheCreatorAndTheCommissionAndNothingElse() public {
        bytes32 key = _delivered();
        uint256 treasuryBefore = usdc.balanceOf(treasury);

        vm.prank(stranger);
        pd.settle(key);

        assertEq(usdc.balanceOf(creator), PRICE);
        assertEq(usdc.balanceOf(feeRecipient), FEE);
        assertEq(usdc.balanceOf(address(pd)), 0, "money was left in escrow");
        assertEq(usdc.balanceOf(treasury), treasuryBefore);
        assertEq(uint8(_state(key)), uint8(PromoDeal.DealState.Settled));
    }

    function test_SettlementCannotHappenTwice() public {
        bytes32 key = _delivered();
        vm.prank(stranger);
        pd.settle(key);
        vm.prank(stranger);
        vm.expectRevert(
            abi.encodeWithSelector(
                PromoDeal.WrongState.selector,
                PromoDeal.DealState.Settled,
                PromoDeal.DealState.Delivered
            )
        );
        pd.settle(key);
    }

    // ------------------------------------------------------------------ //
    // Claim 4: the exit cannot be blocked
    // ------------------------------------------------------------------ //

    function test_AnybodyCanSettleADeliveredDeal() public {
        bytes32 key = _delivered();
        address passerby = address(0xDEAD);
        vm.prank(passerby);
        pd.settle(key);
        assertEq(usdc.balanceOf(creator), PRICE);
    }

    function test_AnybodyCanExpireAStaleDealAndTheMoneyGoesBack() public {
        bytes32 key = _escrowed();
        uint256 treasuryBefore = usdc.balanceOf(treasury);

        vm.warp(DEADLINE + 1);
        vm.prank(stranger);
        pd.expire(key);

        assertEq(uint8(_state(key)), uint8(PromoDeal.DealState.Refunded));
        assertEq(usdc.balanceOf(treasury), treasuryBefore + PRICE + FEE);
        assertEq(usdc.balanceOf(creator), 0);
        assertEq(usdc.balanceOf(feeRecipient), 0, "a commission was taken on a post that never ran");
    }

    function test_RevertWhen_ExpiringBeforeTheDeadline() public {
        bytes32 key = _escrowed();
        vm.prank(stranger);
        vm.expectRevert(abi.encodeWithSelector(PromoDeal.NotYetExpired.selector, DEADLINE));
        pd.expire(key);
    }

    function test_ExpiryAtExactlyTheDeadlineIsStillTooEarly() public {
        bytes32 key = _escrowed();
        vm.warp(DEADLINE);
        vm.prank(stranger);
        vm.expectRevert(abi.encodeWithSelector(PromoDeal.NotYetExpired.selector, DEADLINE));
        pd.expire(key);

        vm.warp(DEADLINE + 1);
        vm.prank(stranger);
        pd.expire(key);
    }

    /// @dev Once the post exists the creator's claim is good, however slow settlement
    /// is. A deadline that could cancel a delivered post would make the escrow a
    /// way to get free promotion.
    function test_ADeliveredDealCannotBeExpiredAwayFromTheCreator() public {
        bytes32 key = _delivered();
        vm.warp(DEADLINE + 365 days);

        vm.prank(business);
        vm.expectRevert(
            abi.encodeWithSelector(
                PromoDeal.WrongState.selector,
                PromoDeal.DealState.Delivered,
                PromoDeal.DealState.Escrowed
            )
        );
        pd.expire(key);

        vm.prank(stranger);
        pd.settle(key);
        assertEq(usdc.balanceOf(creator), PRICE);
    }

    function test_ADeliveredDealCannotBeRejectedAwayFromTheCreator() public {
        bytes32 key = _delivered();
        vm.prank(business);
        vm.expectRevert(
            abi.encodeWithSelector(
                PromoDeal.WrongState.selector,
                PromoDeal.DealState.Delivered,
                PromoDeal.DealState.Quoted
            )
        );
        pd.reject(key);
    }

    // ------------------------------------------------------------------ //
    // Claim 5: the quote's timestamp cannot be rewritten
    // ------------------------------------------------------------------ //

    function test_QuotedAtIsWrittenOnceAndNeverMoves() public {
        bytes32 key = _quote(PRICE, CEILING);
        (,,,,,, uint64 quotedAt,,,,) = pd.deals(key);
        assertEq(quotedAt, uint64(block.timestamp));

        vm.warp(block.timestamp + 3 days);
        vm.prank(business);
        pd.approve(key);
        vm.prank(treasury);
        pd.escrow(key);
        vm.prank(agent);
        pd.markDelivered(key, keccak256("post"));
        vm.prank(stranger);
        pd.settle(key);

        (,,,,,, uint64 after_, uint64 approvedAt,,,) = pd.deals(key);
        assertEq(after_, quotedAt, "quotedAt moved");
        assertGt(approvedAt, quotedAt);
    }

    // ------------------------------------------------------------------ //
    // Rejection and refunds
    // ------------------------------------------------------------------ //

    function test_RejectingAQuoteCostsNobodyAnything() public {
        bytes32 key = _quote(PRICE, CEILING);
        vm.prank(business);
        pd.reject(key);
        assertEq(uint8(_state(key)), uint8(PromoDeal.DealState.Rejected));
        assertEq(usdc.balanceOf(address(pd)), 0);
    }

    function test_RejectingAfterEscrowRefundsThePriceAndTheFee() public {
        bytes32 key = _escrowed();
        uint256 treasuryBefore = usdc.balanceOf(treasury);

        vm.prank(business);
        pd.reject(key);

        assertEq(uint8(_state(key)), uint8(PromoDeal.DealState.Refunded));
        assertEq(usdc.balanceOf(treasury), treasuryBefore + PRICE + FEE);
        assertEq(usdc.balanceOf(feeRecipient), 0);
    }

    function test_ARejectedDealCannotBeRevived() public {
        bytes32 key = _quote(PRICE, CEILING);
        vm.prank(business);
        pd.reject(key);
        vm.prank(business);
        vm.expectRevert(
            abi.encodeWithSelector(
                PromoDeal.WrongState.selector,
                PromoDeal.DealState.Rejected,
                PromoDeal.DealState.Quoted
            )
        );
        pd.approve(key);
    }

    function test_OnlyTheBusinessRejects() public {
        bytes32 key = _quote(PRICE, CEILING);
        vm.prank(agent);
        vm.expectRevert(PromoDeal.NotBusiness.selector);
        pd.reject(key);
    }

    // ------------------------------------------------------------------ //
    // Escrow
    // ------------------------------------------------------------------ //

    function test_EscrowPullsThePriceAndTheCommissionTogether() public {
        bytes32 key = _quote(PRICE, CEILING);
        vm.prank(business);
        pd.approve(key);

        assertEq(pd.totalMinor(key), PRICE + FEE);

        uint256 before = usdc.balanceOf(treasury);
        vm.prank(treasury);
        pd.escrow(key);

        assertEq(usdc.balanceOf(treasury), before - PRICE - FEE);
        assertEq(usdc.balanceOf(address(pd)), PRICE + FEE);
    }

    function test_RevertWhen_EscrowingAnUnapprovedDeal() public {
        bytes32 key = _quote(PRICE, CEILING);
        vm.prank(treasury);
        vm.expectRevert(
            abi.encodeWithSelector(
                PromoDeal.WrongState.selector,
                PromoDeal.DealState.Quoted,
                PromoDeal.DealState.Approved
            )
        );
        pd.escrow(key);
    }

    function test_RevertWhen_SomebodyElseFundsTheEscrow() public {
        bytes32 key = _quote(PRICE, CEILING);
        vm.prank(business);
        pd.approve(key);
        vm.prank(stranger);
        vm.expectRevert(PromoDeal.NotTreasury.selector);
        pd.escrow(key);
    }

    /// @dev The HTS facade's actual failure mode: a polite `false`, not a revert.
    /// A contract that read the return value as success would mark the money
    /// escrowed while it was still in the treasury.
    function test_RevertWhen_TheTokenFailsSilently() public {
        bytes32 key = _quote(PRICE, CEILING);
        vm.prank(business);
        pd.approve(key);

        usdc.setFailSilently(true);
        vm.prank(treasury);
        vm.expectRevert(PromoDeal.TransferFailed.selector);
        pd.escrow(key);

        assertEq(uint8(_state(key)), uint8(PromoDeal.DealState.Approved));
    }

    // ------------------------------------------------------------------ //
    // Deadlines and unknown deals
    // ------------------------------------------------------------------ //

    function test_RevertWhen_QuotingWithADeadlineAlreadyPast() public {
        vm.prank(agent);
        vm.expectRevert(PromoDeal.DeadlinePassed.selector);
        pd.quote(BRIEF, HANDLE, creator, PRICE, CEILING, FEE_BPS, uint64(block.timestamp));
    }

    function test_RevertWhen_ApprovingAfterTheDeadline() public {
        bytes32 key = _quote(PRICE, CEILING);
        vm.warp(DEADLINE + 1);
        vm.prank(business);
        vm.expectRevert(PromoDeal.DeadlinePassed.selector);
        pd.approve(key);
    }

    function test_RevertWhen_MarkingDeliveryAfterTheDeadline() public {
        bytes32 key = _escrowed();
        vm.warp(DEADLINE + 1);
        vm.prank(agent);
        vm.expectRevert(PromoDeal.DeadlinePassed.selector);
        pd.markDelivered(key, keccak256("late post"));
    }

    function test_RevertWhen_TouchingADealThatDoesNotExist() public {
        bytes32 missing = keccak256("nope");
        vm.prank(business);
        vm.expectRevert(PromoDeal.NoDeal.selector);
        pd.approve(missing);

        vm.prank(business);
        vm.expectRevert(PromoDeal.NoDeal.selector);
        pd.reject(missing);

        vm.prank(stranger);
        vm.expectRevert(PromoDeal.NoDeal.selector);
        pd.expire(missing);

        vm.expectRevert(PromoDeal.NoDeal.selector);
        pd.totalMinor(missing);
    }

    function test_TheKeyIsTheBriefAndTheHandleTogether() public view {
        assertEq(pd.dealKey(BRIEF, HANDLE), keccak256(abi.encode(BRIEF, HANDLE)));
        assertTrue(pd.dealKey(BRIEF, HANDLE) != pd.dealKey(HANDLE, BRIEF));
    }

    function test_RevertWhen_ConstructedWithAZeroAddress() public {
        vm.expectRevert(PromoDeal.ZeroAddress.selector);
        new PromoDeal(address(0), treasury, feeRecipient, agent, IERC20(address(usdc)));
        vm.expectRevert(PromoDeal.ZeroAddress.selector);
        new PromoDeal(business, treasury, feeRecipient, agent, IERC20(address(0)));
    }

    // ------------------------------------------------------------------ //
    // A hostile token
    // ------------------------------------------------------------------ //

    function test_RevertWhen_TheTokenReentersSettlement() public {
        ReentrantToken token = new ReentrantToken();
        PromoDeal hostile =
            new PromoDeal(business, treasury, feeRecipient, agent, IERC20(address(token)));

        token.mint(treasury, 1_000_000_000);
        vm.prank(treasury);
        token.approve(address(hostile), type(uint256).max);

        vm.prank(agent);
        bytes32 key = hostile.quote(BRIEF, HANDLE, creator, PRICE, CEILING, FEE_BPS, DEADLINE);
        vm.prank(business);
        hostile.approve(key);
        vm.prank(treasury);
        hostile.escrow(key);
        vm.prank(agent);
        hostile.markDelivered(key, keccak256("post"));

        token.configure(address(hostile), key);
        token.arm(true);

        vm.prank(stranger);
        vm.expectRevert();
        hostile.settle(key);

        assertEq(token.balanceOf(creator), 0, "a reentrant token drained the escrow");
    }

    // ------------------------------------------------------------------ //
    // Arithmetic
    // ------------------------------------------------------------------ //

    function testFuzz_TheCommissionIsNeverMoreThanFifteenPercent(uint128 price, uint16 feeBps)
        public
    {
        price = uint128(bound(uint256(price), 1, uint256(type(uint128).max) / 2));
        feeBps = uint16(bound(uint256(feeBps), 0, 1500));

        vm.prank(agent);
        bytes32 key = pd.quote(BRIEF, HANDLE, creator, price, price, feeBps, DEADLINE);

        uint128 total = pd.totalMinor(key);
        assertGe(total, price);
        assertLe(uint256(total - price), uint256(price) * 1500 / 10_000 + 1);
    }

    function testFuzz_EveryQuotedPriceIsAtOrBelowItsCeiling(uint128 price, uint128 ceiling) public {
        price = uint128(bound(uint256(price), 1, uint256(type(uint128).max) / 2));
        ceiling = uint128(bound(uint256(ceiling), 0, uint256(type(uint128).max) / 2));

        vm.prank(agent);
        if (price > ceiling) {
            vm.expectRevert(abi.encodeWithSelector(PromoDeal.AboveCeiling.selector, price, ceiling));
            pd.quote(BRIEF, HANDLE, creator, price, ceiling, FEE_BPS, DEADLINE);
        } else {
            bytes32 key = pd.quote(BRIEF, HANDLE, creator, price, ceiling, FEE_BPS, DEADLINE);
            (,,, uint128 p, uint128 c,,,,,,) = pd.deals(key);
            assertLe(p, c);
        }
    }
}
