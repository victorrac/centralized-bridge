// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "@openzeppelin/contracts/token/ERC20/ERC20.sol";
import "@openzeppelin/contracts/access/Ownable.sol";

contract IBT is ERC20, Ownable {
    constructor() ERC20("InterBlockchainToken", "IBT") Ownable(msg.sender) {}

    // 1. Minting: Only the "Bridge" (Owner) can mint new tokens
    function mint(address to, uint256 amount) external {
        _mint(to, amount);
    }

    // 2. Burning: Users burn tokens to move them to the other chain
    function burn(uint256 amount) external {
        _burn(msg.sender, amount);
        emit BridgeBurn(msg.sender, amount);
    }

    event BridgeBurn(address indexed user, uint256 amount);
}
