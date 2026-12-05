// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Test} from "forge-std/Test.sol";
import {BackerNote} from "../src/BackerNote.sol";
import {MockUSDC} from "./mocks/MockUSDC.sol";

/// @notice The five properties the instrument is sold on.
///
/// @dev Each `describe`-style group below corresponds to a claim made publicly
/// about the note: the date cannot be manufactured, the price cannot be
/// rewritten, the stream stops by itself, the exit cannot be blocked, and the
/// cap enforces itself. If a test here is deleted, a sentence on the site stops
/// being true.
contract BackerNoteTest is Test {
    BackerNote internal note;
    MockUSDC internal usdc;

    address internal treasury = address(0xBEEF);
    address internal agent = address(0xA6E7);
    address internal creator = address(0xC0FFEE);
    address internal advertiser = address(0xAD);
    address internal stranger = address(0x5747);

    bytes32 internal constant HANDLE = keccak256("x:someone");
    bytes32 internal constant TERMS = keccak256("terms v1");
    uint128 internal constant STREAM = 5_000_000; // $5.00
    uint16 internal constant CAP = 500; // 5.00x

    function setUp() public {
        usdc = new MockUSDC();
        note = new BackerNote(treasury, agent, address(usdc));

        usdc.mint(treasury, 1_000_000_000);
        usdc.mint(advertiser, 1_000_000_000);
        usdc.mint(stranger, 1_000_000_000);

        vm.prank(treasury);
        usdc.approve(address(note), type(uint256).max);
        vm.prank(advertiser);
        usdc.approve(address(note), type(uint256).max);
        vm.prank(stranger);
        usdc.approve(address(note), type(uint256).max);
    }

    function _open() internal {
        vm.prank(treasury);
        note.open(HANDLE, creator, STREAM, CAP, TERMS);
    }

    /// @dev Attest and pay the current period, advancing time to its start first.
    function _payPeriod(uint32 period) internal {
        vm.warp(note.periodStart(HANDLE, period));
        bytes32 att = keccak256(abi.encode("attest", period));
        vm.prank(agent);
        note.attest(HANDLE, att);
        vm.prank(agent);
        note.payPeriod(HANDLE, att);
    }

    // ------------------------------------------------------------------ //
    // Opening
    // ------------------------------------------------------------------ //

    function test_OpenRecordsTheDateAndTheTerms() public {
        vm.warp(1_765_000_000);
        _open();

        BackerNote.Note memory n = note.getNote(HANDLE);
        assertEq(n.creator, creator);
        assertEq(n.openedAt, 1_765_000_000);
        assertEq(n.streamMinor, STREAM);
        assertEq(n.capMultiple, CAP);
        assertEq(n.termsHash, TERMS);
        assertEq(n.refusalHolder, treasury);
        assertEq(uint8(n.state), uint8(BackerNote.NoteState.Active));
    }

    function test_RevertWhen_AgentOpensANote() public {
        // Opening a note is a multi-month commitment to a stranger. It routes
        // through the governed Account or it does not happen.
        vm.prank(agent);
        vm.expectRevert(BackerNote.NotTreasury.selector);
        note.open(HANDLE, creator, STREAM, CAP, TERMS);
    }

    /// @dev The date, the price and the cap are write-once. There is no setter
    /// for any of them anywhere in the contract, so the only way to rewrite one
    /// would be to open the note again - which is what this rejects.
    function test_RevertWhen_ReopeningToRewriteTheTerms() public {
        _open();
        vm.prank(treasury);
        vm.expectRevert(BackerNote.NoteExists.selector);
        note.open(HANDLE, creator, STREAM * 10, CAP, TERMS);
    }

    function test_TheDateSurvivesEveryOtherStateChange() public {
        vm.warp(1_765_000_000);
        _open();
        uint64 openedAt = note.getNote(HANDLE).openedAt;

        _payPeriod(0);
        vm.prank(agent);
        note.recordEarning(HANDLE, 60_000_000);
        vm.prank(treasury);
        note.assign(HANDLE, advertiser);

        assertEq(note.getNote(HANDLE).openedAt, openedAt);
        assertEq(note.getNote(HANDLE).streamMinor, STREAM);
        assertEq(note.getNote(HANDLE).capMultiple, CAP);
    }

    function test_RevertWhen_StreamIsZero() public {
        vm.prank(treasury);
        vm.expectRevert(BackerNote.ZeroStream.selector);
        note.open(HANDLE, creator, 0, CAP, TERMS);
    }

    function test_RevertWhen_CapIsBelowOneTimes() public {
        // A cap under 1.00x would close the note before it had returned what it
        // cost, which is not a cap, it is a trap with the sign flipped.
        vm.prank(treasury);
        vm.expectRevert(BackerNote.BadCapMultiple.selector);
        note.open(HANDLE, creator, STREAM, 99, TERMS);
    }

    // ------------------------------------------------------------------ //
    // The stream, and the mechanical stop-loss
    // ------------------------------------------------------------------ //

    function test_PaysAPeriodAgainstAFreshAttestation() public {
        _open();
        _payPeriod(0);

        assertEq(usdc.balanceOf(creator), STREAM);
        BackerNote.Note memory n = note.getNote(HANDLE);
        assertEq(n.periodsPaid, 1);
        assertEq(n.paidTotalMinor, STREAM);
    }

    function test_RevertWhen_PayingWithNoAttestation() public {
        _open();
        vm.prank(agent);
        vm.expectRevert(BackerNote.NotAttested.selector);
        note.payPeriod(HANDLE, keccak256("made up"));
        assertEq(usdc.balanceOf(creator), 0);
    }

    function test_RevertWhen_PayingWithTheWrongAttestation() public {
        _open();
        vm.prank(agent);
        note.attest(HANDLE, keccak256("real"));

        vm.prank(agent);
        vm.expectRevert(BackerNote.NotAttested.selector);
        note.payPeriod(HANDLE, keccak256("different"));
    }

    function test_RevertWhen_PayingTwiceOnOneAttestation() public {
        _open();
        bytes32 att = keccak256("attest 0");
        vm.prank(agent);
        note.attest(HANDLE, att);
        vm.prank(agent);
        note.payPeriod(HANDLE, att);

        // The second call is now asking about period 1, which has nothing.
        vm.prank(agent);
        vm.expectRevert(BackerNote.NotAttested.selector);
        note.payPeriod(HANDLE, att);
        assertEq(usdc.balanceOf(creator), STREAM);
    }

    /// @dev Backfilling would make the gate meaningless: the agent could wait to
    /// see whether it still wanted to pay, which is the discretion this removes.
    function test_RevertWhen_AttestingAfterTheWindowClosed() public {
        _open();
        vm.warp(block.timestamp + note.ATTEST_WINDOW() + 1);
        vm.prank(agent);
        vm.expectRevert(BackerNote.AttestWindowClosed.selector);
        note.attest(HANDLE, keccak256("late"));
    }

    function test_RevertWhen_AttestingBeforeThePeriodOpens() public {
        _open();
        _payPeriod(0);
        vm.prank(agent);
        vm.expectRevert(BackerNote.PeriodNotStarted.selector);
        note.attest(HANDLE, keccak256("early"));
    }

    function test_RevertWhen_StrangerAttests() public {
        _open();
        vm.prank(stranger);
        vm.expectRevert(BackerNote.NotAgent.selector);
        note.attest(HANDLE, keccak256("not yours"));
    }

    /// @dev The permission that matters most in the contract. If only the agent
    /// could lapse a note, the portfolio's activity numbers would be the agent's
    /// opinion of itself.
    function test_AnyoneCanLapseAnUnattestedNote() public {
        _open();
        vm.warp(block.timestamp + note.ATTEST_WINDOW() + 1);

        vm.prank(stranger);
        note.lapse(HANDLE);

        assertEq(uint8(note.getNote(HANDLE).state), uint8(BackerNote.NoteState.Lapsed));
    }

    function test_RevertWhen_LapsingWhileTheWindowIsOpen() public {
        _open();
        vm.prank(stranger);
        vm.expectRevert(BackerNote.WindowStillOpen.selector);
        note.lapse(HANDLE);
    }

    function test_RevertWhen_LapsingAnAttestedPeriod() public {
        _open();
        vm.prank(agent);
        note.attest(HANDLE, keccak256("attest 0"));
        vm.warp(block.timestamp + note.ATTEST_WINDOW() + 1);

        vm.prank(stranger);
        vm.expectRevert(BackerNote.WindowStillOpen.selector);
        note.lapse(HANDLE);
    }

    function test_RevertWhen_PayingALapsedNote() public {
        _open();
        vm.warp(block.timestamp + note.ATTEST_WINDOW() + 1);
        vm.prank(stranger);
        note.lapse(HANDLE);

        vm.prank(agent);
        vm.expectRevert(BackerNote.NoteNotActive.selector);
        note.payPeriod(HANDLE, keccak256("anything"));
    }

    /// @dev The number the economics rest on: a creator who quits in month one
    /// costs one period, not twelve.
    function test_QuittingAfterOnePeriodCostsOnePeriod() public {
        _open();
        _payPeriod(0);

        vm.warp(note.periodStart(HANDLE, 1) + note.ATTEST_WINDOW() + 1);
        vm.prank(stranger);
        note.lapse(HANDLE);

        assertEq(note.getNote(HANDLE).paidTotalMinor, STREAM);
        assertEq(usdc.balanceOf(creator), STREAM);
    }

    // ------------------------------------------------------------------ //
    // The cap
    // ------------------------------------------------------------------ //

    function test_CapClosesAtExactlyTheMultipleAndNotBefore() public {
        _open();
        _payPeriod(0); // paid 5.00

        // One cent under 5.00x.
        vm.prank(agent);
        note.recordEarning(HANDLE, 24_999_999);
        assertFalse(note.isCapped(HANDLE));
        vm.prank(stranger);
        vm.expectRevert(BackerNote.NotCapped.selector);
        note.closeIfCapped(HANDLE);

        // Exactly 5.00x.
        vm.prank(agent);
        note.recordEarning(HANDLE, 1);
        assertTrue(note.isCapped(HANDLE));

        vm.prank(stranger);
        note.closeIfCapped(HANDLE);
        assertEq(uint8(note.getNote(HANDLE).state), uint8(BackerNote.NoteState.Capped));
    }

    function test_RevertWhen_ClosingANoteThatHasPaidNothing() public {
        _open();
        vm.prank(stranger);
        vm.expectRevert(BackerNote.NotCapped.selector);
        note.closeIfCapped(HANDLE);
    }

    /// @dev A placement is delivered permanently at signing and keeps earning
    /// after the creator stops. Revenue that stopped counting at lapse would let
    /// the holder exceed the cap on exactly the notes where it matters most.
    function test_EarningsStillCountAfterTheNoteLapses() public {
        _open();
        _payPeriod(0);
        vm.warp(note.periodStart(HANDLE, 1) + note.ATTEST_WINDOW() + 1);
        vm.prank(stranger);
        note.lapse(HANDLE);

        vm.prank(agent);
        note.recordEarning(HANDLE, 25_000_000);
        assertTrue(note.isCapped(HANDLE));

        vm.prank(stranger);
        note.closeIfCapped(HANDLE);
        assertEq(uint8(note.getNote(HANDLE).state), uint8(BackerNote.NoteState.Capped));
    }

    function test_RevertWhen_StrangerBooksRevenue() public {
        _open();
        vm.prank(stranger);
        vm.expectRevert(BackerNote.NotAgent.selector);
        note.recordEarning(HANDLE, 1_000_000);
    }

    function test_RevertWhen_PayingACappedNote() public {
        _open();
        _payPeriod(0);
        vm.prank(agent);
        note.recordEarning(HANDLE, 25_000_000);
        vm.prank(stranger);
        note.closeIfCapped(HANDLE);

        vm.warp(note.periodStart(HANDLE, 1));
        vm.prank(agent);
        vm.expectRevert(BackerNote.NoteNotActive.selector);
        note.attest(HANDLE, keccak256("attest 1"));
    }

    // ------------------------------------------------------------------ //
    // Assignment and the exit
    // ------------------------------------------------------------------ //

    function test_AssignMovesTheRightAndThePayout() public {
        _open();
        _payPeriod(0);

        vm.prank(treasury);
        note.assign(HANDLE, advertiser);
        assertEq(note.getNote(HANDLE).refusalHolder, advertiser);

        // The buyout now makes the assignee whole, not the original holder.
        uint256 before = usdc.balanceOf(advertiser);
        vm.prank(stranger);
        note.buyout(HANDLE);
        assertEq(usdc.balanceOf(advertiser) - before, note.MIN_BUYOUT());
    }

    function test_RevertWhen_AgentAssignsARight() public {
        _open();
        vm.prank(agent);
        vm.expectRevert(BackerNote.NotTreasury.selector);
        note.assign(HANDLE, advertiser);
    }

    /// @dev A buyout the holder can refuse is not an exit. There is no gate here
    /// the agent or the treasury controls, and this test is what says so.
    function test_AnyoneCanBuyOutAndNobodyCanBlockIt() public {
        _open();
        _payPeriod(0);

        uint256 treasuryBefore = usdc.balanceOf(treasury);
        vm.prank(stranger);
        note.buyout(HANDLE);

        assertEq(uint8(note.getNote(HANDLE).state), uint8(BackerNote.NoteState.BoughtOut));
        assertEq(usdc.balanceOf(treasury) - treasuryBefore, note.MIN_BUYOUT());
    }

    function test_BuyoutIsTheFloorEarlyAndTheMultipleLater() public {
        _open();
        assertEq(note.buyoutPrice(HANDLE), note.MIN_BUYOUT());

        // 12 x total paid overtakes the $300 floor once paid passes $25.
        for (uint32 i = 0; i < 6; i++) {
            _payPeriod(i);
        }
        assertEq(note.getNote(HANDLE).paidTotalMinor, STREAM * 6);
        assertEq(note.buyoutPrice(HANDLE), STREAM * 6 * note.BUYOUT_MULTIPLE());
    }

    function test_ALapsedNoteCanStillBeBoughtOut() public {
        _open();
        vm.warp(block.timestamp + note.ATTEST_WINDOW() + 1);
        vm.prank(stranger);
        note.lapse(HANDLE);

        vm.prank(stranger);
        note.buyout(HANDLE);
        assertEq(uint8(note.getNote(HANDLE).state), uint8(BackerNote.NoteState.BoughtOut));
    }

    function test_RevertWhen_BuyingOutTwice() public {
        _open();
        vm.prank(stranger);
        note.buyout(HANDLE);
        vm.prank(stranger);
        vm.expectRevert(BackerNote.NoteClosed.selector);
        note.buyout(HANDLE);
    }

    function test_RevertWhen_TheTokenFailsSilently() public {
        // The HTS facade answers "no" politely rather than reverting. A note
        // marked bought out against a transfer that never happened would be the
        // worst possible version of this bug.
        _open();
        usdc.setFailSilently(true);
        vm.prank(stranger);
        vm.expectRevert(BackerNote.TransferFailed.selector);
        note.buyout(HANDLE);
        assertEq(uint8(note.getNote(HANDLE).state), uint8(BackerNote.NoteState.Active));
    }

    // ------------------------------------------------------------------ //
    // Agent rotation
    // ------------------------------------------------------------------ //

    function test_TreasuryCanRotateALeakedAgentKey() public {
        address replacement = address(0xBADA55);
        vm.prank(treasury);
        note.setAgent(replacement);

        _open();
        vm.prank(agent);
        vm.expectRevert(BackerNote.NotAgent.selector);
        note.attest(HANDLE, keccak256("old key"));

        vm.prank(replacement);
        note.attest(HANDLE, keccak256("new key"));
    }

    function test_RevertWhen_AgentRotatesItself() public {
        vm.prank(agent);
        vm.expectRevert(BackerNote.NotTreasury.selector);
        note.setAgent(stranger);
    }

    function test_RevertWhen_TouchingANoteThatDoesNotExist() public {
        vm.prank(agent);
        vm.expectRevert(BackerNote.NoteNotActive.selector);
        note.attest(HANDLE, keccak256("nothing here"));

        vm.expectRevert(BackerNote.NoNote.selector);
        note.buyoutPrice(HANDLE);
    }
}
