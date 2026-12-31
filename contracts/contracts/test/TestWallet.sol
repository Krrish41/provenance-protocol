// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "../NFTMarketplace.sol";

/* Test helper: a contract wallet that can make any call, and can refuse, burn gas or call back when it is paid. */
contract TestWallet {
    enum Mode {
        Accept,
        Reject,
        BurnGas,
        CallBack
    }

    NFTMarketplace private immutable market;
    Mode public mode;
    uint256 public received;
    bytes[] private callbacks;
    uint256 public callbacksBlocked;

    constructor(NFTMarketplace _market) payable {
        market = _market;
    }

    function setMode(Mode _mode, bytes[] memory _callbacks) external {
        mode = _mode;
        callbacks = _callbacks;
    }

    function run(bytes calldata data, uint256 value) external {
        (bool ok, bytes memory reason) = address(market).call{value: value}(data);
        if (!ok) {
            assembly {
                revert(add(reason, 32), mload(reason))
            }
        }
    }

    function mintMany(uint256 count, string calldata uri, uint256 price) external {
        for (uint256 i = 0; i < count; i++) {
            market.createToken{value: market.listingPrice()}(uri, price);
        }
    }

    receive() external payable {
        require(mode != Mode.Reject, "payment refused");
        while (mode == Mode.BurnGas) {}
        received += msg.value;
        if (mode == Mode.CallBack) {
            for (uint256 i = 0; i < callbacks.length; i++) {
                (bool ok, ) = address(market).call(callbacks[i]);
                if (!ok) callbacksBlocked++;
            }
        }
    }
}
