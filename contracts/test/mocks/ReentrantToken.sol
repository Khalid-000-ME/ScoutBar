// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

interface IPromoDealReentry {
    function settle(bytes32 key) external;
}

/// @notice A token that calls back into the escrow during a transfer.
/// @dev Models a hostile HTS facade or a token with a transfer hook. The probe
/// targets `settle`, which is permissionless and pays out twice if it can be
/// reentered between the creator's transfer and the commission's.
contract ReentrantToken {
    uint8 public constant decimals = 6;

    mapping(address => uint256) public balanceOf;
    mapping(address => mapping(address => uint256)) public allowance;

    address public escrow;
    bytes32 public targetKey;
    bool public armed;

    function configure(address escrow_, bytes32 targetKey_) external {
        escrow = escrow_;
        targetKey = targetKey_;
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
            IPromoDealReentry(escrow).settle(targetKey);
        }
        return true;
    }
}
