// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {IERC20} from "./interfaces/IERC20.sol";
import {ReentrancyGuard} from "./utils/ReentrancyGuard.sol";

/// @title PailEscrow
/// @notice Holds the refundable deposit a stranger puts up to send their first
/// message, and settles it after a judgment has been made on what they wrote.
///
/// @dev The design point is that this is *not* a toll. A toll takes money from
/// everyone and so blocks the legitimate stranger too. Here the deposit is
/// returned in full whenever the message turns out to be genuine, which means
/// the people a group wants pay nothing net and the people it does not pay every
/// time they try.
///
/// Three properties the contract is built to guarantee:
///
/// 1. The money cannot be stranded. If no verdict arrives inside the SLA,
///    `expire()` is permissionless and refunds the sender. Nobody - not the
///    judge, not the recipient, not the deployer - can hold a deposit open
///    forever by doing nothing.
/// 2. The judge cannot pay itself. Forfeits go to `policy.treasury` and nowhere
///    else, and the treasury is set by the recipient, not by the judge.
/// 3. Every settlement names the authority that permitted it. `settle()` records
///    a `govRef`, the identifier of the Bloxchain governed-Account transaction
///    that authorised this verdict, so an on-chain transfer here is traceable to
///    the governance decision behind it.
contract PailEscrow is ReentrancyGuard {
    // --------------------------------------------------------------------- //
    // Types
    // --------------------------------------------------------------------- //

    enum Status {
        None,
        Open,
        Refunded,
        Forfeited,
        Appealed
    }

    struct Deposit {
        address sender;
        address recipient;
        address asset;
        uint256 amount;
        uint64 createdAt;
        uint64 deadline;
        /// @dev keccak256 of the encrypted message body: the commitment to what
        /// was actually judged. Zero until settled, and necessarily so - the
        /// deposit is paid before the message is written, so the sender has
        /// nothing to commit to at that point. Recording it here at settlement
        /// is what binds a deposit to one specific message: the same hash
        /// appears in the HCS verdict, so anyone can check that the judgment
        /// published and the settlement paid refer to the same text. The
        /// commitment is public; the text itself never touches the chain.
        bytes32 bodyHash;
        bytes32 reasonHash;
        /// @dev Identifier of the governance transaction that authorised the
        /// settlement. Zero until settled.
        bytes32 govRef;
        Status status;
        /// @dev True once the forfeited stake has actually left for the
        /// treasury. A forfeit is not swept while an appeal can still be filed,
        /// because an overturned appeal has to be payable out of this contract.
        bool swept;
    }

    struct Policy {
        /// @dev Relayer permitted to apply a verdict. It only ever holds a
        /// verdict that a governed Account already authorised; see `govRef`.
        address judge;
        address appellate;
        /// @dev Where forfeits land. Never the judge.
        address treasury;
        address asset;
        uint256 price;
        uint64 slaSeconds;
        uint64 appealWindow;
        uint256 appealFee;
        bool configured;
    }

    // --------------------------------------------------------------------- //
    // Storage
    // --------------------------------------------------------------------- //

    mapping(uint256 => Deposit) public deposits;
    mapping(address => Policy) public policyOf;
    mapping(address => uint32) public refundCount;
    mapping(address => uint32) public forfeitCount;

    /// @dev Ids start at 1 so that a zero id reliably means "no deposit".
    uint256 public nextId = 1;

    /// @notice Floor on the stake, in minor units of a 6-decimal asset.
    /// @dev Judging one message costs the agent roughly $0.011 in inference,
    /// consensus and gas. A stake below ~25x that cannot fund the judgment it
    /// asks for, so the contract refuses to let a recipient configure an inbox
    /// that loses money on every message it filters.
    uint256 public constant MIN_PRICE = 250_000;

    uint64 public constant MIN_SLA = 60;
    uint64 public constant MAX_SLA = 7 days;
    uint64 public constant MAX_APPEAL_WINDOW = 30 days;

    // --------------------------------------------------------------------- //
    // Events
    // --------------------------------------------------------------------- //

    event PolicySet(
        address indexed recipient,
        address judge,
        address appellate,
        address treasury,
        address asset,
        uint256 price,
        uint64 slaSeconds
    );

    event Deposited(
        uint256 indexed id,
        address indexed recipient,
        address indexed sender,
        address asset,
        uint256 amount,
        uint64 deadline
    );

    event Settled(
        uint256 indexed id,
        address indexed recipient,
        bool refunded,
        uint256 amount,
        bytes32 bodyHash,
        bytes32 reasonHash,
        bytes32 govRef
    );

    event Swept(uint256 indexed id, address indexed recipient, address treasury, uint256 amount);

    event Expired(uint256 indexed id, address indexed recipient, address indexed sender, uint256 amount);

    event Appealed(uint256 indexed id, address indexed recipient, address indexed sender, uint256 fee);

    event AppealResolved(
        uint256 indexed id, address indexed recipient, bool overturned, uint256 amount, bytes32 reasonHash
    );

    // --------------------------------------------------------------------- //
    // Errors
    // --------------------------------------------------------------------- //

    error NotConfigured();
    error NotOpen();
    error NotJudge();
    error NotAppellate();
    error NotSender();
    error NotForfeited();
    error BelowMinPrice();
    error BadSla();
    error BadAppealWindow();
    error ZeroAddress();
    error TreasuryIsJudge();
    error DeadlineNotPassed();
    error DeadlinePassed();
    error AppealWindowClosed();
    error TransferFailed();
    error EmptyBodyHash();
    error AlreadySwept();
    error AppealWindowOpen();
    error NothingToSweep();

    // --------------------------------------------------------------------- //
    // Configuration
    // --------------------------------------------------------------------- //

    /// @notice Configure the calling recipient's inbox.
    /// @dev Only the recipient may set their own policy, so a judge cannot
    /// redirect its own payout. `treasury == judge` is rejected outright: the
    /// whole claim of the system is that the agent earns the money without being
    /// able to keep it, and that claim has to hold in the contract rather than in
    /// a README.
    function setPolicy(Policy calldata p) external {
        if (p.judge == address(0) || p.treasury == address(0) || p.asset == address(0)) revert ZeroAddress();
        if (p.appellate == address(0)) revert ZeroAddress();
        if (p.treasury == p.judge) revert TreasuryIsJudge();
        if (p.price < MIN_PRICE) revert BelowMinPrice();
        if (p.slaSeconds < MIN_SLA || p.slaSeconds > MAX_SLA) revert BadSla();
        if (p.appealWindow > MAX_APPEAL_WINDOW) revert BadAppealWindow();

        Policy storage stored = policyOf[msg.sender];
        stored.judge = p.judge;
        stored.appellate = p.appellate;
        stored.treasury = p.treasury;
        stored.asset = p.asset;
        stored.price = p.price;
        stored.slaSeconds = p.slaSeconds;
        stored.appealWindow = p.appealWindow;
        stored.appealFee = p.appealFee;
        stored.configured = true;

        emit PolicySet(msg.sender, p.judge, p.appellate, p.treasury, p.asset, p.price, p.slaSeconds);
    }

    // --------------------------------------------------------------------- //
    // Sender path
    // --------------------------------------------------------------------- //

    /// @notice Put up the deposit required to reach `recipient`.
    /// @dev Takes no body hash. The deposit comes first and the message is
    /// written afterwards, in the group, so at this point there is no text to
    /// commit to. An earlier version took a hash here and callers passed the
    /// hash of an empty string, which looked like a commitment and bound
    /// nothing. The real commitment is recorded by `settle`.
    /// @param recipient The inbox being addressed.
    /// @return id The deposit id, quoted back to the sender and published in the
    /// verdict log.
    function deposit(address recipient) external nonReentrant returns (uint256 id) {
        Policy memory p = policyOf[recipient];
        if (!p.configured) revert NotConfigured();

        id = nextId++;
        uint64 deadline = uint64(block.timestamp) + p.slaSeconds;

        deposits[id] = Deposit({
            sender: msg.sender,
            recipient: recipient,
            asset: p.asset,
            amount: p.price,
            createdAt: uint64(block.timestamp),
            deadline: deadline,
            bodyHash: bytes32(0),
            reasonHash: bytes32(0),
            govRef: bytes32(0),
            status: Status.Open,
            swept: false
        });

        _pull(p.asset, msg.sender, p.price);

        emit Deposited(id, recipient, msg.sender, p.asset, p.price, deadline);
    }

    /// @notice Return a deposit that never got a verdict in time.
    /// @dev Permissionless on purpose. This is the sender's guarantee that
    /// silence costs them nothing, and it is what a Hedera Scheduled Transaction
    /// calls at the deadline so that no keeper or operator has to be trusted to
    /// run.
    function expire(uint256 id) external nonReentrant {
        Deposit storage d = deposits[id];
        if (d.status != Status.Open) revert NotOpen();
        if (block.timestamp <= d.deadline) revert DeadlineNotPassed();

        d.status = Status.Refunded;
        refundCount[d.recipient] += 1;

        _push(d.asset, d.sender, d.amount);

        emit Expired(id, d.recipient, d.sender, d.amount);
    }

    // --------------------------------------------------------------------- //
    // Judge path
    // --------------------------------------------------------------------- //

    /// @notice Apply a verdict to an open deposit.
    /// @param refund True returns the stake to the sender; false sends it to the
    /// recipient's treasury.
    /// @param bodyHash keccak256 of the encrypted body that was judged. Rejected
    /// if zero: a settlement that does not say which message it was about is
    /// not auditable, and this is the only point at which the message exists.
    /// @param reasonHash keccak256 of the published reason record, so the verdict
    /// text in the HCS log can be proved to be the one that was settled on.
    /// @param govRef Identifier of the governed-Account transaction that
    /// authorised this settlement. Recorded, not verified on this chain - the
    /// governed Account lives on a chain this contract cannot read, and the
    /// binding is the recorded reference plus the judge role, not a cross-chain
    /// call. See the README's chain-split note.
    function settle(uint256 id, bool refund, bytes32 bodyHash, bytes32 reasonHash, bytes32 govRef)
        external
        nonReentrant
    {
        Deposit storage d = deposits[id];
        if (d.status != Status.Open) revert NotOpen();
        if (msg.sender != policyOf[d.recipient].judge) revert NotJudge();
        if (block.timestamp > d.deadline) revert DeadlinePassed();
        if (bodyHash == bytes32(0)) revert EmptyBodyHash();

        d.bodyHash = bodyHash;
        d.reasonHash = reasonHash;
        d.govRef = govRef;

        if (refund) {
            d.status = Status.Refunded;
            d.swept = true;
            refundCount[d.recipient] += 1;
            _push(d.asset, d.sender, d.amount);
        } else {
            d.status = Status.Forfeited;
            forfeitCount[d.recipient] += 1;

            // The stake only leaves for the treasury once the sender can no
            // longer contest the verdict. An inbox that waives appeals
            // (appealWindow == 0) settles in the same transaction; otherwise the
            // funds wait here and `sweep()` releases them.
            if (policyOf[d.recipient].appealWindow == 0) {
                d.swept = true;
                _push(d.asset, policyOf[d.recipient].treasury, d.amount);
            }
        }

        emit Settled(id, d.recipient, refund, d.amount, bodyHash, reasonHash, govRef);
    }

    // --------------------------------------------------------------------- //
    // Appeal path
    // --------------------------------------------------------------------- //

    /// @notice Release a forfeited stake to the treasury once it can no longer
    /// be appealed.
    /// @dev Permissionless, like `expire()`. The group does not have to trust the
    /// agent or the operator to remember to pay it: anyone can push a settled
    /// forfeit through once the appeal window has closed.
    function sweep(uint256 id) external nonReentrant {
        Deposit storage d = deposits[id];
        if (d.status != Status.Forfeited) revert NotForfeited();
        if (d.swept) revert AlreadySwept();

        Policy memory p = policyOf[d.recipient];
        if (block.timestamp <= uint256(d.createdAt) + p.appealWindow) revert AppealWindowOpen();

        d.swept = true;
        _push(d.asset, p.treasury, d.amount);

        emit Swept(id, d.recipient, p.treasury, d.amount);
    }

    /// @notice Contest a forfeit. Costs a fee, refunded if the appeal succeeds.
    /// @dev The fee exists so appealing is not free to automate, and it is
    /// returned on an overturn so that being right is never expensive.
    function appeal(uint256 id) external nonReentrant {
        Deposit storage d = deposits[id];
        if (d.status != Status.Forfeited) revert NotForfeited();
        if (msg.sender != d.sender) revert NotSender();
        // Once the stake has gone to the treasury there is nothing here to
        // return, so the appeal has to be filed before the sweep.
        if (d.swept) revert AlreadySwept();

        Policy memory p = policyOf[d.recipient];
        if (block.timestamp > uint256(d.createdAt) + p.appealWindow) revert AppealWindowClosed();

        d.status = Status.Appealed;

        if (p.appealFee > 0) _pull(p.asset, msg.sender, p.appealFee);

        emit Appealed(id, d.recipient, msg.sender, p.appealFee);
    }

    /// @notice Second judgment on a contested forfeit.
    /// @dev An overturn repairs the counters as well as the balance, so the
    /// public refund rate reflects the corrected record rather than the first
    /// agent's mistake.
    function resolveAppeal(uint256 id, bool overturn, bytes32 reasonHash) external nonReentrant {
        Deposit storage d = deposits[id];
        if (d.status != Status.Appealed) revert NotOpen();

        Policy memory p = policyOf[d.recipient];
        if (msg.sender != p.appellate) revert NotAppellate();

        d.reasonHash = reasonHash;

        if (overturn) {
            d.status = Status.Refunded;
            d.swept = true;
            forfeitCount[d.recipient] -= 1;
            refundCount[d.recipient] += 1;
            // Both the stake and the appeal fee are still held here, because a
            // forfeit under appeal is never swept. Being right costs nothing.
            _push(p.asset, d.sender, d.amount + p.appealFee);
        } else {
            d.status = Status.Forfeited;
            d.swept = true;
            _push(p.asset, p.treasury, d.amount + p.appealFee);
        }

        emit AppealResolved(id, d.recipient, overturn, d.amount, reasonHash);
    }

    // --------------------------------------------------------------------- //
    // Views
    // --------------------------------------------------------------------- //

    /// @notice Refund rate for a recipient, in basis points.
    /// @dev Published so that a gatekeeper cannot quietly become greedy: an agent
    /// that keeps too much destroys the reachability its own inbox is selling.
    function refundRateBps(address recipient) external view returns (uint32) {
        uint32 refunds = refundCount[recipient];
        uint32 forfeits = forfeitCount[recipient];
        uint32 total = refunds + forfeits;
        if (total == 0) return 0;
        // casting to 'uint32' is safe because the quotient is at most 10_000
        // forge-lint: disable-next-line(unsafe-typecast)
        return uint32((uint256(refunds) * 10_000) / total);
    }

    function getDeposit(uint256 id) external view returns (Deposit memory) {
        return deposits[id];
    }

    function getPolicy(address recipient) external view returns (Policy memory) {
        return policyOf[recipient];
    }

    // --------------------------------------------------------------------- //
    // Transfers
    // --------------------------------------------------------------------- //

    /// @dev HTS tokens reached through the EVM facade can answer a failed
    /// transfer with `false` rather than a revert, so the boolean is checked
    /// explicitly. A silent false here would mean a deposit marked settled that
    /// never moved.
    function _pull(address asset, address from, uint256 amount) private {
        if (!IERC20(asset).transferFrom(from, address(this), amount)) revert TransferFailed();
    }

    function _push(address asset, address to, uint256 amount) private {
        if (!IERC20(asset).transfer(to, amount)) revert TransferFailed();
    }
}
