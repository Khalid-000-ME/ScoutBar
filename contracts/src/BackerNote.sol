// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {IERC20} from "./interfaces/IERC20.sol";
import {ReentrancyGuard} from "./utils/ReentrancyGuard.sol";

/// @title BackerNote
/// @notice A small, activity-gated stream paid to a creator, in exchange for a
/// permanent credit delivered at signing and the assignable right to match any
/// future sponsorship offer.
///
/// @dev The instrument has two parts and the split is the whole design. The
/// placement is delivered the moment the money starts and survives the creator
/// quitting, because there is nothing left for them to perform. First refusal is
/// a promise of future cooperation, which is exactly what evaporates when
/// somebody walks away. Part A is what the holder owns; part B is what they
/// trade.
///
/// Five properties the contract exists to guarantee, each of which would
/// otherwise be a promise in a README:
///
/// 1. The date cannot be manufactured. `openedAt` is written once, at `open`,
///    and there is no function anywhere that can change it. A held right is only
///    sellable because a buyer can trust when it was acquired, so the one field
///    that makes the instrument worth anything is the one field nobody can
///    touch - not the creator, not the agent, not the treasury.
/// 2. The price cannot be rewritten after the fact. Same reasoning, same
///    treatment, for `streamMinor` and `capMultiple`.
/// 3. The stop-loss is mechanical. `payPeriod` reverts without an attestation
///    recorded inside that period's window, and `lapse` is permissionless, so a
///    note whose creator has stopped posting is stopped by anyone who notices.
///    The agent cannot keep a dead note alive to flatter its own portfolio.
/// 4. The exit cannot be blocked. `buyout` accepts payment from any address and
///    has no gate the holder controls. A creator who wants out is never
///    negotiating with the person who profits from them staying in.
/// 5. The cap enforces itself. `closeIfCapped` is permissionless, so once the
///    holder has grossed `capMultiple` times what it paid, the creator - or
///    anybody acting for them - can close the note and keep everything after.
contract BackerNote is ReentrancyGuard {
    // --------------------------------------------------------------------- //
    // Types
    // --------------------------------------------------------------------- //

    enum NoteState {
        None,
        Active,
        Lapsed,
        Assigned,
        BoughtOut,
        Capped
    }

    struct Note {
        /// @dev Payout address. The plaintext handle is never on-chain; see `handleHash`.
        address creator;
        /// @dev Who currently holds first refusal: the agent, or an assignee.
        address refusalHolder;
        /// @dev Written once at `open`. The valuable field.
        uint64 openedAt;
        uint64 lastPaidAt;
        uint32 periodsPaid;
        /// @dev Per-period amount, USDC minor units. Written once at `open`.
        uint128 streamMinor;
        uint128 paidTotalMinor;
        /// @dev What the holder has grossed against this note. Drives the cap.
        uint128 earnedTotalMinor;
        /// @dev 500 = 5.00x. Written once at `open`.
        uint16 capMultiple;
        /// @dev Hash of the standard contract text, matching terms.scout.eth.
        bytes32 termsHash;
        NoteState state;
    }

    // --------------------------------------------------------------------- //
    // Constants
    // --------------------------------------------------------------------- //

    /// @dev One stream period.
    uint64 public constant PERIOD = 30 days;

    /// @dev How long after a period opens the agent has to attest activity. Past
    /// this, with nothing recorded, the note is lapsable by anyone.
    uint64 public constant ATTEST_WINDOW = 7 days;

    /// @dev Floor on the buyout, so a note bought out in month one is still
    /// worth retiring rather than worth evading.
    uint128 public constant MIN_BUYOUT = 300_000_000;

    /// @dev Multiple of everything paid so far. 12x, per the published terms.
    uint128 public constant BUYOUT_MULTIPLE = 12;

    uint16 public constant MIN_CAP_MULTIPLE = 100;
    uint16 public constant MAX_CAP_MULTIPLE = 10_000;

    // --------------------------------------------------------------------- //
    // Storage
    // --------------------------------------------------------------------- //

    /// @dev The governed Account. Every commitment routes through it.
    address public immutable treasury;

    /// @dev USDC, through the HTS facade on Hedera.
    IERC20 public immutable asset;

    /// @dev The agent that attests, pays and books revenue. Rotatable by the
    /// treasury, because a hot key that cannot be replaced is a key you cannot
    /// retire after a leak.
    address public agent;

    mapping(bytes32 => Note) private _notes;

    /// @dev handleHash => period => attestation id, as published to HCS.
    mapping(bytes32 => mapping(uint32 => bytes32)) public attestationOf;

    // --------------------------------------------------------------------- //
    // Events
    // --------------------------------------------------------------------- //

    event AgentSet(address indexed agent);
    event Opened(
        bytes32 indexed handleHash,
        address indexed creator,
        uint128 streamMinor,
        uint16 capMultiple,
        bytes32 termsHash,
        uint64 openedAt
    );
    event Attested(bytes32 indexed handleHash, uint32 indexed period, bytes32 attestationId);
    event Paid(bytes32 indexed handleHash, address indexed creator, uint32 indexed period, uint128 amount);
    event Lapsed(bytes32 indexed handleHash, uint32 missedPeriod, address by);
    event Earned(bytes32 indexed handleHash, uint128 amount, uint128 earnedTotal);
    event Assigned(bytes32 indexed handleHash, address indexed from, address indexed to);
    event BoughtOut(bytes32 indexed handleHash, address indexed payer, address indexed paidTo, uint128 amount);
    event Capped(bytes32 indexed handleHash, uint128 paidTotal, uint128 earnedTotal, address by);

    // --------------------------------------------------------------------- //
    // Errors
    // --------------------------------------------------------------------- //

    error NotTreasury();
    error NotAgent();
    error ZeroAddress();
    error NoteExists();
    error NoNote();
    error NoteNotActive();
    error NoteClosed();
    error ZeroStream();
    error BadCapMultiple();
    error PeriodNotStarted();
    error AttestWindowClosed();
    error AlreadyAttested();
    error NotAttested();
    error WindowStillOpen();
    error NotCapped();
    error TransferFailed();
    error EmptyAttestation();

    // --------------------------------------------------------------------- //
    // Construction
    // --------------------------------------------------------------------- //

    constructor(address treasury_, address agent_, address asset_) {
        if (treasury_ == address(0) || agent_ == address(0) || asset_ == address(0)) revert ZeroAddress();
        treasury = treasury_;
        agent = agent_;
        asset = IERC20(asset_);
        emit AgentSet(agent_);
    }

    modifier onlyTreasury() {
        if (msg.sender != treasury) revert NotTreasury();
        _;
    }

    modifier onlyAgent() {
        if (msg.sender != agent) revert NotAgent();
        _;
    }

    function setAgent(address agent_) external onlyTreasury {
        if (agent_ == address(0)) revert ZeroAddress();
        agent = agent_;
        emit AgentSet(agent_);
    }

    // --------------------------------------------------------------------- //
    // Opening
    // --------------------------------------------------------------------- //

    /// @notice Open a note against a candidate.
    /// @dev Only the treasury, because opening a note is a multi-month financial
    /// commitment to a stranger and that is exactly the class of action a human
    /// should be able to see before it executes. The agent proposes; the governed
    /// Account's rules decide whether it goes through unattended.
    ///
    /// `handleHash` is `keccak256(surface + ":" + normalizedHandle)`. The
    /// plaintext handle never reaches this contract, because the register is
    /// public and permanent and a published list of people somebody is betting
    /// on is not ours to create.
    function open(bytes32 handleHash, address creator, uint128 streamMinor, uint16 capMultiple, bytes32 termsHash)
        external
        onlyTreasury
    {
        if (creator == address(0)) revert ZeroAddress();
        if (streamMinor == 0) revert ZeroStream();
        if (capMultiple < MIN_CAP_MULTIPLE || capMultiple > MAX_CAP_MULTIPLE) revert BadCapMultiple();

        Note storage n = _notes[handleHash];
        // Never more than one note per creator, and a reopen would be a rewrite
        // of `openedAt` by another name.
        if (n.state != NoteState.None) revert NoteExists();

        n.creator = creator;
        n.refusalHolder = treasury;
        n.openedAt = uint64(block.timestamp);
        n.streamMinor = streamMinor;
        n.capMultiple = capMultiple;
        n.termsHash = termsHash;
        n.state = NoteState.Active;

        emit Opened(handleHash, creator, streamMinor, capMultiple, termsHash, n.openedAt);
    }

    // --------------------------------------------------------------------- //
    // The stream
    // --------------------------------------------------------------------- //

    /// @notice When period `period` opens, in seconds.
    function periodStart(bytes32 handleHash, uint32 period) public view returns (uint64) {
        Note storage n = _notes[handleHash];
        if (n.state == NoteState.None) revert NoNote();
        return n.openedAt + uint64(period) * PERIOD;
    }

    /// @notice Record that the creator was active in the current period.
    /// @dev Only inside that period's window. Attesting late is not allowed,
    /// because an attestation that can be backfilled is not a gate: the agent
    /// would simply wait to see whether it wanted to keep paying, which is the
    /// discretion this whole mechanism exists to remove.
    function attest(bytes32 handleHash, bytes32 attestationId) external onlyAgent {
        Note storage n = _notes[handleHash];
        if (n.state != NoteState.Active && n.state != NoteState.Assigned) revert NoteNotActive();
        if (attestationId == bytes32(0)) revert EmptyAttestation();

        uint32 period = n.periodsPaid;
        uint64 start = n.openedAt + uint64(period) * PERIOD;
        if (block.timestamp < start) revert PeriodNotStarted();
        if (block.timestamp >= start + ATTEST_WINDOW) revert AttestWindowClosed();
        if (attestationOf[handleHash][period] != bytes32(0)) revert AlreadyAttested();

        attestationOf[handleHash][period] = attestationId;
        emit Attested(handleHash, period, attestationId);
    }

    /// @notice Pay one period of the stream.
    /// @dev Reverts without an attestation for exactly this period. That is the
    /// stop-loss: a creator who quits in month one costs one period, not twelve,
    /// and the limit is arithmetic rather than somebody remembering to stop.
    function payPeriod(bytes32 handleHash, bytes32 attestationId) external onlyAgent nonReentrant {
        Note storage n = _notes[handleHash];
        if (n.state != NoteState.Active && n.state != NoteState.Assigned) revert NoteNotActive();

        uint32 period = n.periodsPaid;
        bytes32 recorded = attestationOf[handleHash][period];
        if (recorded == bytes32(0) || recorded != attestationId) revert NotAttested();

        uint128 amount = n.streamMinor;
        n.periodsPaid = period + 1;
        n.paidTotalMinor += amount;
        n.lastPaidAt = uint64(block.timestamp);

        _pull(treasury, n.creator, amount);

        emit Paid(handleHash, n.creator, period, amount);
    }

    /// @notice Stop a note whose attestation window closed with nothing in it.
    /// @dev Permissionless on purpose, and this is the single most important
    /// permission in the contract. If only the agent could lapse a note, the
    /// portfolio's activity numbers would be the agent's opinion. Anyone can
    /// call this, so they are not.
    function lapse(bytes32 handleHash) external {
        Note storage n = _notes[handleHash];
        if (n.state != NoteState.Active && n.state != NoteState.Assigned) revert NoteNotActive();

        uint32 period = n.periodsPaid;
        uint64 start = n.openedAt + uint64(period) * PERIOD;
        if (block.timestamp < start + ATTEST_WINDOW) revert WindowStillOpen();
        if (attestationOf[handleHash][period] != bytes32(0)) revert WindowStillOpen();

        n.state = NoteState.Lapsed;
        emit Lapsed(handleHash, period, msg.sender);
    }

    // --------------------------------------------------------------------- //
    // Revenue and the cap
    // --------------------------------------------------------------------- //

    /// @notice Book revenue earned against this note, for cap enforcement.
    /// @dev Recorded even once the note has lapsed: a placement is delivered
    /// permanently at signing and keeps earning after the creator stops, which
    /// is the whole reason the instrument is shaped this way. Revenue that
    /// stopped counting at lapse would let the holder exceed the cap on exactly
    /// the notes where the cap matters most.
    function recordEarning(bytes32 handleHash, uint128 amount) external onlyAgent {
        Note storage n = _notes[handleHash];
        if (n.state == NoteState.None) revert NoNote();
        if (n.state == NoteState.BoughtOut || n.state == NoteState.Capped) revert NoteClosed();

        n.earnedTotalMinor += amount;
        emit Earned(handleHash, amount, n.earnedTotalMinor);
    }

    /// @notice Whether the holder has grossed `capMultiple` times what it paid.
    function isCapped(bytes32 handleHash) public view returns (bool) {
        Note storage n = _notes[handleHash];
        if (n.state == NoteState.None) revert NoNote();
        // Multiplied out rather than divided, so the boundary is exact at
        // 5.00x instead of landing wherever integer division leaves it.
        return uint256(n.earnedTotalMinor) * 100 >= uint256(n.paidTotalMinor) * uint256(n.capMultiple);
    }

    /// @notice Close a note that has hit its cap. All further upside is the
    /// creator's.
    /// @dev Permissionless, so the creator can enforce their own cap without
    /// asking the party who benefits from it not being enforced.
    function closeIfCapped(bytes32 handleHash) external {
        Note storage n = _notes[handleHash];
        if (n.state == NoteState.None) revert NoNote();
        if (n.state == NoteState.BoughtOut || n.state == NoteState.Capped) revert NoteClosed();
        // A note that has paid nothing has grossed nothing to measure against,
        // and `0 >= 0` would otherwise close every note the moment it opened.
        if (n.paidTotalMinor == 0) revert NotCapped();
        if (!isCapped(handleHash)) revert NotCapped();

        n.state = NoteState.Capped;
        emit Capped(handleHash, n.paidTotalMinor, n.earnedTotalMinor, msg.sender);
    }

    // --------------------------------------------------------------------- //
    // Assignment and exit
    // --------------------------------------------------------------------- //

    /// @notice Transfer first refusal to a third party.
    /// @dev Treasury only, and the governed Account holds this for review
    /// regardless of size. Handing a right over somebody's future inventory to a
    /// stranger is not a routine action, whatever it is worth.
    function assign(bytes32 handleHash, address to) external onlyTreasury {
        if (to == address(0)) revert ZeroAddress();
        Note storage n = _notes[handleHash];
        if (n.state != NoteState.Active && n.state != NoteState.Assigned) revert NoteNotActive();

        address from = n.refusalHolder;
        n.refusalHolder = to;
        n.state = NoteState.Assigned;

        emit Assigned(handleHash, from, to);
    }

    /// @notice What it costs to retire this note right now.
    function buyoutPrice(bytes32 handleHash) public view returns (uint128) {
        Note storage n = _notes[handleHash];
        if (n.state == NoteState.None) revert NoNote();
        uint128 multiple = n.paidTotalMinor * BUYOUT_MULTIPLE;
        return multiple > MIN_BUYOUT ? multiple : MIN_BUYOUT;
    }

    /// @notice Retire the note. Open to anyone paying on the creator's behalf.
    /// @dev No gate the holder controls, deliberately. A buyout the agent could
    /// refuse is not an exit, and a cheap unconditional exit is most of what
    /// separates this from the kind of deal it would be embarrassing to publish.
    /// Payment goes to whoever currently holds the right, so an assignee is made
    /// whole by the same call.
    function buyout(bytes32 handleHash) external nonReentrant {
        Note storage n = _notes[handleHash];
        if (n.state == NoteState.None) revert NoNote();
        if (n.state == NoteState.BoughtOut || n.state == NoteState.Capped) revert NoteClosed();

        uint128 price = buyoutPrice(handleHash);
        address paidTo = n.refusalHolder;

        n.state = NoteState.BoughtOut;

        _pull(msg.sender, paidTo, price);

        emit BoughtOut(handleHash, msg.sender, paidTo, price);
    }

    // --------------------------------------------------------------------- //
    // Views
    // --------------------------------------------------------------------- //

    function getNote(bytes32 handleHash) external view returns (Note memory) {
        return _notes[handleHash];
    }

    function exists(bytes32 handleHash) external view returns (bool) {
        return _notes[handleHash].state != NoteState.None;
    }

    // --------------------------------------------------------------------- //
    // Internals
    // --------------------------------------------------------------------- //

    /// @dev `transferFrom` rather than a balance held here, so the float stays
    /// in the governed Account where its spending rules live. A token that
    /// returns false instead of reverting is treated as a failure either way.
    function _pull(address from, address to, uint128 amount) private {
        bool ok = asset.transferFrom(from, to, amount);
        if (!ok) revert TransferFailed();
    }
}
