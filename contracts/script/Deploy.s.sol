// SPDX-License-Identifier: MIT
pragma solidity 0.8.26;

import {Script, console2} from "forge-std/Script.sol";
import {GateFeeVault} from "../src/GateFeeVault.sol";
import {Gate} from "../src/Gate.sol";

/**
 * Deploys Gate on Elysium mainnet: the fee vault and the gate registry. Creating a gate costs CREATE_FEE (0.02 HYPE by
 * default), CREATOR_SHARE_BPS (50%) of it to the coin's creator.
 *
 *   forge script script/Deploy.s.sol --rpc-url <elysium rpc> --broadcast --account <keystore>
 */
contract Deploy is Script {
    function run() external returns (GateFeeVault vault, Gate gate) {
        if (block.chainid != 99901 && !vm.envOr("ALLOW_OTHER_CHAIN", false)) {
            revert("Not Elysium mainnet (chain 99901)");
        }
        vm.startBroadcast();
        address owner = vm.envOr("OWNER", msg.sender);
        address treasury = vm.envOr("TREASURY", owner);
        vault = new GateFeeVault(owner, treasury);
        gate = new Gate(
            owner,
            payable(address(vault)),
            vm.envOr("CREATE_FEE", uint256(0.02 ether)),
            uint16(vm.envOr("CREATOR_SHARE_BPS", uint256(5000)))
        );
        vm.stopBroadcast();
        console2.log("GateFeeVault:", address(vault));
        console2.log("Gate:        ", address(gate));
        console2.log("Owner:", owner, "Treasury:", treasury);
        console2.log("Deployed at block (approx):", block.number);
    }
}
