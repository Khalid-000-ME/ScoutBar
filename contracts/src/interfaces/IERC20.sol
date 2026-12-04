// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/// @notice Minimal ERC-20 surface used by the escrow.
/// @dev Declared locally rather than pulled from a library submodule so the
/// repository compiles from a cold clone with no `forge install` step. USDC on
/// Hedera is an HTS token exposed through an EVM facade at a 20-byte address,
/// and it answers this interface.
interface IERC20 {
    function transfer(address to, uint256 amount) external returns (bool);
    function transferFrom(address from, address to, uint256 amount) external returns (bool);
    function balanceOf(address account) external view returns (uint256);
    function decimals() external view returns (uint8);
}
