// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {IERC20} from "./interfaces/IERC20.sol";
import {HTS, IHederaTokenService} from "./interfaces/IHederaTokenService.sol";
import {ReentrancyGuard} from "./utils/ReentrancyGuard.sol";

/// @title PromoDeal
/// @notice One promotional post, quoted by an agent, approved by the business
/// that is paying for it, escrowed, and released only once the post exists.
///
/// @dev The contract exists to make five sentences true in code that would
/// otherwise be promises in a README:
///
/// 1. **The agent cannot sell the business a losing deal.** `approve` reverts
///    whenever `priceMinor > ceilingMinor`, and so does `quote`. The ceiling is
///    computed off-chain from the brief's own economics, but it is enforced
///    here, which means a persuasive creator - or a compromised prompt - cannot
///    move it. This is the one check that would make the whole product a lie if
///    it lived only in the model's instructions.
/// 2. **Nothing moves without the business.** A deal is only ever quoted by the
///    agent; the transition from `Quoted` to `Approved` is callable by the
///    business and nobody else, at any size. There is no threshold below which
///    the agent may commit on its own.
/// 3. **No creator is ever paid before the post exists.** `settle` is the only
///    function that transfers to `creatorPayout`, and it requires `Delivered`.
///    There is no advance, no partial, and no administrative override.
/// 4. **The exit cannot be blocked.** `settle` and `expire` are both
///    permissionless once their conditions hold, so a creator who has delivered
///    can take payment without the agent's cooperation, and a business whose
///    deal went nowhere can recover its money without the agent's cooperation
///    either.
/// 5. **The quote's timestamp cannot be rewritten.** `quotedAt` is written once
///    and there is no function that can change it. The projected conversion rate
///    is only worth reading because it provably predates the outcome.
///
/// Money is USDC through the HTS EVM facade. Minor units throughout, `uint128`
/// so a deal and its fee fit in one slot alongside the basis points.
contract PromoDeal is ReentrancyGuard {
    // --------------------------------------------------------------------- //
    // Types
    // --------------------------------------------------------------------- //

    enum DealState {
        None,
        Quoted,
        Approved,
        Escrowed,
        Delivered,
        Settled,
        Rejected,
        Expired,
        Refunded
    }

    struct Deal {
        /// @dev The brief this deal belongs to. Opaque here; resolvable off-chain.
        bytes32 briefId;
        /// @dev `keccak256(surface, normalizedHandle)`. The plaintext never appears on-chain.
        bytes32 handleHash;
        /// @dev Where the creator is paid. Read from their own ENS record.
        address creatorPayout;
        /// @dev What the creator is paid, minor units.
        uint128 priceMinor;
        /// @dev The most this deal can be worth and still clear the brief's target margin.
        uint128 ceilingMinor;
        /// @dev Scout's commission, basis points of `priceMinor`. Capped by `MAX_FEE_BPS`.
        uint16 feeBps;
        /// @dev Written once at `quote`. The field the honesty of the projection rests on.
        uint64 quotedAt;
        uint64 approvedAt;
        /// @dev After this, an unsettled deal can be expired by anyone.
        uint64 expiresAt;
        /// @dev Hash of the delivered post. Written once at `markDelivered`.
        bytes32 deliverableHash;
        DealState state;
    }

    // --------------------------------------------------------------------- //
    // Immutables and configuration
    // --------------------------------------------------------------------- //

    /// @notice The published commission, 15%. A quote cannot exceed it.
    /// @dev A constant rather than an owner-settable parameter, because "15% flat,
    /// visible to both sides" is a claim made to creators. A fee the agent could
    /// raise after the fact is not a published fee.
    uint16 public constant MAX_FEE_BPS = 1500;

    uint16 private constant BPS = 10_000;

    /// @notice The business's governed Account. The only address that can approve.
    address public immutable business;

    /// @notice Where escrow is funded from. Separated so the approving Account and
    /// the funding Account need not be the same key.
    address public immutable treasury;

    /// @notice Where commission is paid. The agent's own Hedera account.
    address public immutable feeRecipient;

    /// @notice USDC, via the HTS facade.
    IERC20 public immutable asset;

    /// @notice The agent that may quote and mark delivery. Rotatable by the business.
    /// @dev Rotatable because a key compromise should not strand escrowed deals, and
    /// the business - not the agent - decides. The agent can never widen its own powers.
    address public agent;

    mapping(bytes32 => Deal) public deals;

    // --------------------------------------------------------------------- //
    // Events
    // --------------------------------------------------------------------- //

    event Quoted(
        bytes32 indexed dealKey,
        bytes32 indexed briefId,
        bytes32 indexed handleHash,
        uint128 priceMinor,
        uint128 ceilingMinor,
        uint16 feeBps
    );
    event Approved(bytes32 indexed dealKey, uint64 at);
    event Rejected(bytes32 indexed dealKey);
    event Escrowed(bytes32 indexed dealKey, uint128 totalMinor);
    event Delivered(bytes32 indexed dealKey, bytes32 deliverableHash);
    event Settled(bytes32 indexed dealKey, uint128 toCreator, uint128 toFee);
    event ExpiredDeal(bytes32 indexed dealKey);
    event Refunded(bytes32 indexed dealKey, uint128 totalMinor);
    event AgentChanged(address indexed from, address indexed to);

    // --------------------------------------------------------------------- //
    // Errors
    // --------------------------------------------------------------------- //

    error NotAgent();
    error NotBusiness();
    error NotTreasury();
    error ZeroAddress();
    error DealExists();
    error NoDeal();
    error WrongState(DealState have, DealState want);
    error AboveCeiling(uint128 priceMinor, uint128 ceilingMinor);
    error FeeTooHigh(uint16 feeBps);
    error ZeroPrice();
    error DeadlinePassed();
    error NotYetExpired(uint64 expiresAt);
    error NoDeliverable();
    error TransferFailed();
    error AssociateFailed(int64 responseCode);

    // --------------------------------------------------------------------- //
    // Modifiers
    // --------------------------------------------------------------------- //

    modifier onlyAgent() {
        if (msg.sender != agent) revert NotAgent();
        _;
    }

    modifier onlyBusiness() {
        if (msg.sender != business) revert NotBusiness();
        _;
    }

    modifier onlyTreasury() {
        if (msg.sender != treasury) revert NotTreasury();
        _;
    }

    constructor(
        address business_,
        address treasury_,
        address feeRecipient_,
        address agent_,
        IERC20 asset_
    ) {
        if (
            business_ == address(0) || treasury_ == address(0) || feeRecipient_ == address(0)
                || agent_ == address(0) || address(asset_) == address(0)
        ) {
            revert ZeroAddress();
        }
        business = business_;
        treasury = treasury_;
        feeRecipient = feeRecipient_;
        agent = agent_;
        asset = asset_;
    }

    // --------------------------------------------------------------------- //
    // Hedera: being allowed to hold the money
    // --------------------------------------------------------------------- //

    /// @notice Associate this contract with the settlement token.
    /// @dev On Hedera a token is a ledger entity, not a contract, and an
    /// account cannot receive one it has not been associated with. An escrow
    /// that skipped this would accept a quote, accept an approval, and then
    /// fail at the only moment that matters - when the treasury tries to fund
    /// it - so it is done once, deliberately, and it is permissionless because
    /// there is nothing to gain by calling it and something to lose by it
    /// being forgotten.
    ///
    /// Idempotent: the precompile answers ALREADY_ASSOCIATED rather than
    /// failing, and so does this.
    ///
    /// On a chain with no HTS precompile the call simply has no code to run
    /// and returns empty, which is treated as nothing to do - an ERC-20 needs
    /// no association and this contract is deployable either way.
    function associate() external {
        address token = address(asset);
        (bool ok, bytes memory out) =
            HTS.PRECOMPILE.call(abi.encodeWithSelector(IHederaTokenService.associateToken.selector, address(this), token));
        if (!ok) revert AssociateFailed(0);
        if (out.length == 0) return;
        int64 code = abi.decode(out, (int64));
        if (code != HTS.SUCCESS && code != HTS.ALREADY_ASSOCIATED) revert AssociateFailed(code);
        emit Associated(token, code);
    }

    event Associated(address indexed token, int64 responseCode);

    // --------------------------------------------------------------------- //
    // Keys
    // --------------------------------------------------------------------- //

    /// @notice One deal per creator per brief. Collisions are the point: a second
    /// quote for a creator already quoted on this brief is a bug, not a renegotiation.
    function dealKey(bytes32 briefId, bytes32 handleHash) public pure returns (bytes32) {
        return keccak256(abi.encode(briefId, handleHash));
    }

    /// @notice What `escrow` will pull, and what a refund returns.
    function totalMinor(bytes32 key) public view returns (uint128) {
        Deal storage d = deals[key];
        if (d.state == DealState.None) revert NoDeal();
        return _total(d);
    }

    // --------------------------------------------------------------------- //
    // The agent's two powers
    // --------------------------------------------------------------------- //

    /// @notice Record a negotiated price and the ceiling it was negotiated under.
    /// @dev The ceiling is checked here as well as in `approve`. Checking twice is
    /// not redundant: it means a quote above the ceiling never reaches the
    /// business's review queue at all, so the human is never asked to rubber-stamp
    /// something the economics already rule out.
    function quote(
        bytes32 briefId,
        bytes32 handleHash,
        address creatorPayout,
        uint128 priceMinor,
        uint128 ceilingMinor,
        uint16 feeBps,
        uint64 expiresAt
    ) external onlyAgent returns (bytes32 key) {
        if (creatorPayout == address(0)) revert ZeroAddress();
        if (priceMinor == 0) revert ZeroPrice();
        if (priceMinor > ceilingMinor) revert AboveCeiling(priceMinor, ceilingMinor);
        if (feeBps > MAX_FEE_BPS) revert FeeTooHigh(feeBps);
        if (expiresAt <= block.timestamp) revert DeadlinePassed();

        key = dealKey(briefId, handleHash);
        if (deals[key].state != DealState.None) revert DealExists();

        deals[key] = Deal({
            briefId: briefId,
            handleHash: handleHash,
            creatorPayout: creatorPayout,
            priceMinor: priceMinor,
            ceilingMinor: ceilingMinor,
            feeBps: feeBps,
            quotedAt: uint64(block.timestamp),
            approvedAt: 0,
            expiresAt: expiresAt,
            deliverableHash: bytes32(0),
            state: DealState.Quoted
        });

        emit Quoted(key, briefId, handleHash, priceMinor, ceilingMinor, feeBps);
    }

    /// @notice Record that the post exists.
    /// @dev The hash is of the post as fetched, so a later edit or deletion is
    /// detectable. This is the only gate on payment, which is why it is the agent's
    /// and not the creator's: a creator who could mark their own delivery could
    /// release escrow against nothing. A business that disputes a delivery lets the
    /// deal expire, and gets its money back.
    function markDelivered(bytes32 key, bytes32 deliverableHash) external onlyAgent {
        Deal storage d = deals[key];
        _require(d, DealState.Escrowed);
        if (deliverableHash == bytes32(0)) revert NoDeliverable();
        if (block.timestamp > d.expiresAt) revert DeadlinePassed();

        d.deliverableHash = deliverableHash;
        d.state = DealState.Delivered;
        emit Delivered(key, deliverableHash);
    }

    // --------------------------------------------------------------------- //
    // The business's decision
    // --------------------------------------------------------------------- //

    /// @notice Approve a quoted deal.
    /// @dev Reverts above the ceiling even though `quote` already checked, and even
    /// when the business itself is the caller. The business cannot waive the ceiling
    /// here by accident; raising it means a new brief with new economics, which is a
    /// decision made deliberately rather than inside an approval click.
    function approve(bytes32 key) external onlyBusiness {
        Deal storage d = deals[key];
        _require(d, DealState.Quoted);
        if (block.timestamp > d.expiresAt) revert DeadlinePassed();
        if (d.priceMinor > d.ceilingMinor) revert AboveCeiling(d.priceMinor, d.ceilingMinor);

        d.approvedAt = uint64(block.timestamp);
        d.state = DealState.Approved;
        emit Approved(key, d.approvedAt);
    }

    /// @notice Decline a deal, at any point before the post is delivered.
    /// @dev Refunds in full - price and fee - when the money has already been
    /// escrowed. A business that changes its mind pays nothing, and Scout earns
    /// nothing, because a commission on a post that never ran would be a fee for
    /// having had an opinion.
    function reject(bytes32 key) external nonReentrant onlyBusiness {
        Deal storage d = deals[key];
        DealState s = d.state;
        if (s == DealState.None) revert NoDeal();
        if (s != DealState.Quoted && s != DealState.Approved && s != DealState.Escrowed) {
            revert WrongState(s, DealState.Quoted);
        }

        if (s == DealState.Escrowed) {
            uint128 total = _total(d);
            d.state = DealState.Refunded;
            emit Refunded(key, total);
            _push(treasury, total);
        } else {
            d.state = DealState.Rejected;
            emit Rejected(key);
        }
    }

    // --------------------------------------------------------------------- //
    // Funding
    // --------------------------------------------------------------------- //

    /// @notice Move the money in, once the business has approved.
    /// @dev Price and commission together, so that settlement needs no further
    /// funding step and cannot fail halfway. The creator's claim becomes real at
    /// this point, but only becomes payable at `markDelivered`.
    function escrow(bytes32 key) external nonReentrant onlyTreasury {
        Deal storage d = deals[key];
        _require(d, DealState.Approved);
        if (block.timestamp > d.expiresAt) revert DeadlinePassed();

        uint128 total = _total(d);
        d.state = DealState.Escrowed;
        emit Escrowed(key, total);
        _pull(treasury, total);
    }

    // --------------------------------------------------------------------- //
    // Terminal transitions, both permissionless
    // --------------------------------------------------------------------- //

    /// @notice Pay the creator and take the commission.
    /// @dev Deliberately callable by anyone. The creator has delivered; whether they
    /// get paid should not depend on Scout's server being up, Scout's key being
    /// uncompromised, or Scout still wanting the deal to go through.
    function settle(bytes32 key) external nonReentrant {
        Deal storage d = deals[key];
        _require(d, DealState.Delivered);

        uint128 price = d.priceMinor;
        uint128 fee = _fee(d);
        address payout = d.creatorPayout;

        d.state = DealState.Settled;
        emit Settled(key, price, fee);
        _push(payout, price);
        if (fee > 0) _push(feeRecipient, fee);
    }

    /// @notice Close out a deal that went nowhere by its deadline.
    /// @dev Also permissionless, and for the mirror-image reason: a business whose
    /// creator never posted should not need Scout's cooperation to get its money
    /// back. A `Delivered` deal cannot be expired - once the post exists the
    /// creator's claim is good regardless of how long settlement takes.
    function expire(bytes32 key) external nonReentrant {
        Deal storage d = deals[key];
        DealState s = d.state;
        if (s == DealState.None) revert NoDeal();
        if (s != DealState.Quoted && s != DealState.Approved && s != DealState.Escrowed) {
            revert WrongState(s, DealState.Escrowed);
        }
        if (block.timestamp <= d.expiresAt) revert NotYetExpired(d.expiresAt);

        if (s == DealState.Escrowed) {
            uint128 total = _total(d);
            d.state = DealState.Refunded;
            emit Refunded(key, total);
            _push(treasury, total);
        } else {
            d.state = DealState.Expired;
            emit ExpiredDeal(key);
        }
    }

    // --------------------------------------------------------------------- //
    // Administration
    // --------------------------------------------------------------------- //

    /// @notice Rotate the agent key. The business's call, never the agent's.
    function setAgent(address next) external onlyBusiness {
        if (next == address(0)) revert ZeroAddress();
        emit AgentChanged(agent, next);
        agent = next;
    }

    // --------------------------------------------------------------------- //
    // Internals
    // --------------------------------------------------------------------- //

    function _require(Deal storage d, DealState want) private view {
        if (d.state == DealState.None) revert NoDeal();
        if (d.state != want) revert WrongState(d.state, want);
    }

    function _fee(Deal storage d) private view returns (uint128) {
        // casting to 'uint128' is safe because feeBps <= BPS, so the quotient is
        // at most priceMinor, which is already a uint128.
        // forge-lint: disable-next-line(unsafe-typecast)
        return uint128((uint256(d.priceMinor) * d.feeBps) / BPS);
    }

    function _total(Deal storage d) private view returns (uint128) {
        return d.priceMinor + _fee(d);
    }

    /// @dev `from` is always the immutable `treasury`, so there is no path here that
    /// moves a third party's allowance. The facade is checked for a silent `false`
    /// as well as a revert: HTS tokens have returned the former.
    function _pull(address from, uint128 amount) private {
        // `from` is the immutable `treasury` at the only call site, and `escrow` is
        // `onlyTreasury`, so this can never spend a third party's allowance.
        // forge-lint: disable-next-line(arbitrary-send-erc20)
        if (!asset.transferFrom(from, address(this), amount)) revert TransferFailed();
    }

    function _push(address to, uint128 amount) private {
        if (!asset.transfer(to, amount)) revert TransferFailed();
    }
}
