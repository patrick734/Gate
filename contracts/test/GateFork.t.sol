// SPDX-License-Identifier: MIT
pragma solidity 0.8.26;

import {Test} from "forge-std/Test.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {GateFeeVault} from "../src/GateFeeVault.sol";
import {Gate} from "../src/Gate.sol";

/// Gates on a live Montra coin on a fork of Elysium. Skipped unless ELYSIUM_RPC_URL is set.
///   ELYSIUM_RPC_URL=https://rpc.elysium.kinetiq.xyz forge test --match-contract GateFork -vv
contract GateForkTest is Test {
    address constant ROOM = 0x431387f7f22370553B15cC561cD325CFd0b70ac1;
    address constant ROOM_CREATOR = 0xB08Abe37b9Dd68cc6916061f05b8e75C4c5B5f31;

    function setUp() public {
        string memory url = vm.envOr("ELYSIUM_RPC_URL", string(""));
        if (bytes(url).length == 0) vm.skip(true);
        vm.createSelectFork(url);
    }

    function test_gatesOnRoom() public {
        GateFeeVault vault = new GateFeeVault(address(this), address(this));
        Gate gate = new Gate(address(this), payable(address(vault)), 0.02 ether, 5000);
        address admin = makeAddr("admin");
        address fan = makeAddr("fan");
        vm.deal(admin, 1 ether);
        deal(ROOM, fan, 2_000_000 ether);
        vm.prank(admin);
        uint256 hold = gate.createGate{value: 0.02 ether}(ROOM, Gate.Kind.Hold, 1_000_000 ether, 0, "ROOM holders");
        vm.prank(admin);
        uint256 locked = gate.createGate{value: 0.02 ether}(ROOM, Gate.Kind.Lock, 1_000_000 ether, 3 days, "ROOM lockers");
        assertFalse(gate.getGate(hold).official);
        assertTrue(gate.hasPass(hold, fan));
        assertFalse(gate.hasPass(locked, fan));
        vm.startPrank(fan);
        IERC20(ROOM).approve(address(gate), 1_500_000 ether);
        gate.lock(ROOM, 1_500_000 ether);
        gate.link(keccak256("telegram 777 + bot secret"));
        vm.stopPrank();
        vm.warp(block.timestamp + 3 days);
        assertTrue(gate.hasPass(locked, fan));
        assertTrue(gate.hasPassByCode(locked, keccak256("telegram 777 + bot secret")));
        assertTrue(gate.hasPass(hold, fan)); // 0.5M in the wallet + 1.5M locked
        // $ROOM's creator earned half of each gate fee.
        assertEq(gate.owed(ROOM_CREATOR), 0.02 ether);
        vm.prank(fan);
        gate.unlock(ROOM, 1_500_000 ether);
        assertFalse(gate.hasPass(locked, fan));
        assertEq(IERC20(ROOM).balanceOf(fan), 2_000_000 ether);
    }
}
