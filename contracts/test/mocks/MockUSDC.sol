// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/// @notice A 6-decimal token that behaves the way the HTS facade does.
/// @dev Deliberately returns `false` instead of reverting when a transfer
/// cannot be made, because that is the failure mode the escrow has to survive:
/// a token that answers "no" politely while the caller marks the deposit
/// settled.
contract MockUSDC {
    string public name = "Mock USD Coin";
    string public symbol = "USDC";
    uint8 public constant decimals = 6;

    mapping(address => uint256) public balanceOf;
    mapping(address => mapping(address => uint256)) public allowance;

    /// @dev Flips every transfer to a silent failure, for the failure-path test.
    bool public failSilently;

    function setFailSilently(bool value) external {
        failSilently = value;
    }

    function mint(address to, uint256 amount) external {
        balanceOf[to] += amount;
    }

    function approve(address spender, uint256 amount) external returns (bool) {
        allowance[msg.sender][spender] = amount;
        return true;
    }

    function transfer(address to, uint256 amount) external returns (bool) {
        if (failSilently) return false;
        if (balanceOf[msg.sender] < amount) return false;
        balanceOf[msg.sender] -= amount;
        balanceOf[to] += amount;
        return true;
    }

    function transferFrom(address from, address to, uint256 amount) external returns (bool) {
        if (failSilently) return false;
        if (balanceOf[from] < amount) return false;
        if (allowance[from][msg.sender] < amount) return false;
        allowance[from][msg.sender] -= amount;
        balanceOf[from] -= amount;
        balanceOf[to] += amount;
        return true;
    }
}
