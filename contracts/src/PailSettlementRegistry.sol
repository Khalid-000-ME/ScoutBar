// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/// @title PailSettlementRegistry
/// @notice The on-chain record of which verdicts a governed Account has
/// authorised, and the only thing the gatekeeper agent is allowed to ask for.
///
/// @dev Why this contract exists.
///
/// The escrow holding the deposits is on Hedera, because a half-dollar
/// refundable stake is only viable where fees are a rounding error. The governed
/// Account that reviews the agent is a Bloxchain Account, and Bloxchain's
/// official deployments do not include Hedera. Neither chain can read the other.
///
/// So the authority is split, deliberately and visibly:
///
///   - This contract lives on a chain Bloxchain supports. Its owner is the
///     governed Account, which means a verdict can only be authorised by going
///     through that Account's rules: refunds and small forfeits execute under a
///     pre-approved path, large forfeits sit in the Account's time lock until the
///     group owner approves or cancels them, and a payout out of the treasury
///     always waits for the owner.
///   - `authorizeVerdict` emits `VerdictAuthorized`. The settlement relayer
///     watches for that event and only then calls `settle()` on Hedera, passing
///     the same `settlementId` so the Hedera transfer names the authorisation
///     that permitted it.
///
/// What that buys, concretely: if the group owner cancels a held forfeit, this
/// contract never emits, the relayer never settles, the escrow's SLA lapses, and
/// `expire()` returns the stake to the sender. A rejected governance action
/// changes the outcome on Hedera without either chain reading the other.
///
/// What it does not claim: this is not a cross-chain message. The binding is the
/// settlement id recorded on both sides plus the relayer's restriction to the
/// escrow's judge role. The README states this in the same terms.
contract PailSettlementRegistry {
    struct Authorization {
        uint256 escrowId;
        uint256 amount;
        bytes32 reasonHash;
        uint64 authorizedAt;
        bool refund;
        bool exists;
    }

    /// @notice The Bloxchain governed Account. Immutable: a registry whose owner
    /// can be swapped is a registry with no guarantee behind it.
    address public immutable governedAccount;

    /// @notice Hedera chain id these authorisations apply to, recorded so an
    /// authorisation cannot be replayed against a different deployment.
    uint256 public immutable hederaChainId;

    /// @notice Escrow address on Hedera, as a 20-byte EVM address.
    address public immutable escrow;

    mapping(bytes32 => Authorization) public authorizations;
    uint256 public authorizedCount;

    event VerdictAuthorized(
        bytes32 indexed settlementId,
        uint256 indexed escrowId,
        bool refund,
        uint256 amount,
        bytes32 reasonHash,
        uint256 hederaChainId,
        address escrow
    );

    error NotGovernedAccount();
    error AlreadyAuthorized();
    error ZeroAddress();
    error EmptySettlementId();

    constructor(address governedAccount_, address escrow_, uint256 hederaChainId_) {
        if (governedAccount_ == address(0) || escrow_ == address(0)) revert ZeroAddress();
        governedAccount = governedAccount_;
        escrow = escrow_;
        hederaChainId = hederaChainId_;
    }

    /// @notice Record that a verdict may be settled.
    /// @dev Callable only by the governed Account, so every authorisation has
    /// already passed that Account's roles, function whitelist and time lock.
    /// The agent itself can never reach this function directly.
    function authorizeVerdict(
        bytes32 settlementId,
        uint256 escrowId,
        bool refund,
        uint256 amount,
        bytes32 reasonHash
    ) external {
        if (msg.sender != governedAccount) revert NotGovernedAccount();
        if (settlementId == bytes32(0)) revert EmptySettlementId();
        if (authorizations[settlementId].exists) revert AlreadyAuthorized();

        authorizations[settlementId] = Authorization({
            escrowId: escrowId,
            amount: amount,
            reasonHash: reasonHash,
            authorizedAt: uint64(block.timestamp),
            refund: refund,
            exists: true
        });
        authorizedCount += 1;

        emit VerdictAuthorized(settlementId, escrowId, refund, amount, reasonHash, hederaChainId, escrow);
    }

    function isAuthorized(bytes32 settlementId) external view returns (bool) {
        return authorizations[settlementId].exists;
    }

    function getAuthorization(bytes32 settlementId) external view returns (Authorization memory) {
        return authorizations[settlementId];
    }
}
