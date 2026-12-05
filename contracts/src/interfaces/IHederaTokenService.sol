// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/// @notice The part of Hedera's token service precompile this contract needs.
/// @dev HTS tokens are not ERC-20 contracts. They are ledger entities exposed
/// through a facade at a 20-byte address, and an account - including a
/// contract - cannot hold one until it has been *associated* with it. That is
/// a real difference from an ERC-20 and not a formality: a transfer to an
/// unassociated account fails, so an escrow that has never associated cannot
/// receive the money it is supposed to hold.
interface IHederaTokenService {
    function associateToken(address account, address token) external returns (int64 responseCode);
}

/// @dev The precompile's fixed address, and the two response codes that mean
/// "you are associated now": success, and already done.
library HTS {
    address internal constant PRECOMPILE = address(0x167);
    int64 internal constant SUCCESS = 22;
    int64 internal constant ALREADY_ASSOCIATED = 194;
}
