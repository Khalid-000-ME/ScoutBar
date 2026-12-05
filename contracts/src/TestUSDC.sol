// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/// @notice A six-decimal stand-in for USDC, for test networks only.
/// @dev On Hedera, USDC is an HTS token behind an EVM facade, and on a test
/// network there is no such token to point at. This is what the escrow is
/// given there instead.
///
/// Two deliberate properties, both of which make it a *harder* token to hold
/// than real USDC rather than an easier one:
///
///  - `mint` is open. It is a faucet. Anyone reading this contract should
///    conclude immediately that a balance here means nothing, which is the
///    correct conclusion on a test network and the reason this contract must
///    never be deployed anywhere else.
///  - Transfers return `false` on failure instead of reverting, exactly as the
///    HTS facade does. A contract that only ever meets a reverting token will
///    one day meet this one and mark a deposit settled that never arrived.
contract TestUSDC {
    string public constant name = "Test USD Coin";
    string public constant symbol = "USDC";
    uint8 public constant decimals = 6;

    uint256 public totalSupply;
    mapping(address => uint256) public balanceOf;
    mapping(address => mapping(address => uint256)) public allowance;

    event Transfer(address indexed from, address indexed to, uint256 value);
    event Approval(address indexed owner, address indexed spender, uint256 value);

    /// @notice Open faucet. Test networks only.
    function mint(address to, uint256 amount) external {
        balanceOf[to] += amount;
        totalSupply += amount;
        emit Transfer(address(0), to, amount);
    }

    function approve(address spender, uint256 amount) external returns (bool) {
        allowance[msg.sender][spender] = amount;
        emit Approval(msg.sender, spender, amount);
        return true;
    }

    function transfer(address to, uint256 amount) external returns (bool) {
        if (balanceOf[msg.sender] < amount) return false;
        unchecked {
            balanceOf[msg.sender] -= amount;
            balanceOf[to] += amount;
        }
        emit Transfer(msg.sender, to, amount);
        return true;
    }

    function transferFrom(address from, address to, uint256 amount) external returns (bool) {
        if (balanceOf[from] < amount) return false;
        uint256 allowed = allowance[from][msg.sender];
        if (allowed < amount) return false;
        unchecked {
            if (allowed != type(uint256).max) allowance[from][msg.sender] = allowed - amount;
            balanceOf[from] -= amount;
            balanceOf[to] += amount;
        }
        emit Transfer(from, to, amount);
        return true;
    }
}
