// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/// @notice Single-slot reentrancy guard.
/// @dev The escrow's state machine already makes reentry unprofitable - every
/// settlement path requires `Status.Open` and writes the terminal status before
/// it transfers - but the guard stays as a second, cheaper line of defence
/// against a malicious HTS facade or token hook.
abstract contract ReentrancyGuard {
    uint256 private constant NOT_ENTERED = 1;
    uint256 private constant ENTERED = 2;

    uint256 private _status = NOT_ENTERED;

    error Reentrancy();

    modifier nonReentrant() {
        if (_status == ENTERED) revert Reentrancy();
        _status = ENTERED;
        _;
        _status = NOT_ENTERED;
    }
}
