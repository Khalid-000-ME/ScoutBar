// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

interface IPailEscrowReentry {
    function expire(uint256 id) external;
}

/// @notice A token that calls back into the escrow during a transfer.
/// @dev Models a hostile HTS facade or a token with a transfer hook. The probe
/// targets `expire`, which is the only permissionless state-changing path, so a
/// successful reentry would be able to double-pay a deposit.
contract ReentrantToken {
    uint8 public constant decimals = 6;

    mapping(address => uint256) public balanceOf;
    mapping(address => mapping(address => uint256)) public allowance;

    address public escrow;
    uint256 public targetId;
    bool public armed;

    function configure(address escrow_, uint256 targetId_) external {
        escrow = escrow_;
        targetId = targetId_;
    }

    function arm(bool value) external {
        armed = value;
    }

    function mint(address to, uint256 amount) external {
        balanceOf[to] += amount;
    }

    function approve(address spender, uint256 amount) external returns (bool) {
        allowance[msg.sender][spender] = amount;
        return true;
    }

    function transferFrom(address from, address to, uint256 amount) external returns (bool) {
        if (balanceOf[from] < amount) return false;
        balanceOf[from] -= amount;
        balanceOf[to] += amount;
        return true;
    }

    function transfer(address to, uint256 amount) external returns (bool) {
        if (balanceOf[msg.sender] < amount) return false;
        balanceOf[msg.sender] -= amount;
        balanceOf[to] += amount;

        if (armed) {
            armed = false;
            // Should revert with Reentrancy() and take the whole outer call with it.
            IPailEscrowReentry(escrow).expire(targetId);
        }
        return true;
    }
}
