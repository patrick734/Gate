// SPDX-License-Identifier: MIT
pragma solidity 0.8.26;

import {Test} from "forge-std/Test.sol";
import {ERC20} from "@openzeppelin/contracts/token/ERC20/ERC20.sol";
import {GateFeeVault} from "../src/GateFeeVault.sol";
import {Gate} from "../src/Gate.sol";

contract Coin is ERC20 {
    address public creator;

    constructor(address creator_) ERC20("Coin", "COIN") {
        creator = creator_;
    }

    function mint(address to, uint256 amount) external {
        _mint(to, amount);
    }
}

/// Takes 1% of every transfer.
contract TaxCoin is ERC20 {
    constructor() ERC20("Tax", "TAX") {}

    function mint(address to, uint256 amount) external {
        _mint(to, amount);
    }

    function _update(address from, address to, uint256 value) internal override {
        if (from != address(0) && to != address(0)) {
            super._update(from, address(0xdead), value / 100);
            value -= value / 100;
        }
        super._update(from, to, value);
    }
}

contract GateTest is Test {
    GateFeeVault vault;
    Gate gate;
    Coin coin;
    address dev = makeAddr("dev");
    address admin = makeAddr("admin");
    address alice = makeAddr("alice");
    address bob = makeAddr("bob");
    uint256 constant FEE = 0.02 ether;

    function setUp() public {
        vm.warp(1_800_000_000);
        vault = new GateFeeVault(address(this), makeAddr("treasury"));
        gate = new Gate(address(this), payable(address(vault)), FEE, 5000);
        coin = new Coin(dev);
        vm.deal(admin, 10 ether);
        vm.deal(dev, 10 ether);
        coin.mint(alice, 1000 ether);
        coin.mint(bob, 1000 ether);
        vm.prank(alice);
        coin.approve(address(gate), type(uint256).max);
        vm.prank(bob);
        coin.approve(address(gate), type(uint256).max);
    }

    function _create(address who, Gate.Kind kind, uint256 min, uint40 age) internal returns (uint256 id) {
        vm.prank(who);
        id = gate.createGate{value: FEE}(address(coin), kind, min, age, "holders");
    }

    function test_holdGate_followsTheLiveBalance() public {
        uint256 id = _create(admin, Gate.Kind.Hold, 500 ether, 0);
        assertTrue(gate.hasPass(id, alice));
        (bool ok, uint256 amount, uint256 age) = gate.passOf(id, alice);
        assertTrue(ok);
        assertEq(amount, 1000 ether);
        assertEq(age, 0);
        // Alice sends most of it away: no pass.
        vm.prank(alice);
        coin.transfer(bob, 600 ether);
        assertFalse(gate.hasPass(id, alice));
        // Locked tokens still count for a Hold gate.
        vm.prank(alice);
        gate.lock(address(coin), 400 ether);
        assertEq(coin.balanceOf(alice), 0);
        assertFalse(gate.hasPass(id, alice));
        coin.mint(alice, 100 ether);
        assertTrue(gate.hasPass(id, alice));
        bool[] memory many = gate.hasPasses(id, _two(alice, makeAddr("nobody")));
        assertTrue(many[0]);
        assertFalse(many[1]);
    }

    function test_lockGate_needsAmountAndAge() public {
        uint256 id = _create(admin, Gate.Kind.Lock, 300 ether, 7 days);
        // Holding isn't enough for a Lock gate.
        assertFalse(gate.hasPass(id, alice));
        vm.prank(alice);
        gate.lock(address(coin), 300 ether);
        assertFalse(gate.hasPass(id, alice)); // not old enough
        vm.warp(block.timestamp + 7 days);
        assertTrue(gate.hasPass(id, alice));
        // Unlocking part drops it below the minimum: pass gone, tokens back.
        vm.prank(alice);
        gate.unlock(address(coin), 1 ether);
        assertFalse(gate.hasPass(id, alice));
        assertEq(coin.balanceOf(alice), 701 ether);
        // Locking it back in averages the age: 299 tokens 7 days old + 1 new ≈ 6.98 days.
        vm.prank(alice);
        gate.lock(address(coin), 1 ether);
        (, , uint256 age) = gate.passOf(id, alice);
        assertEq(age, (7 days * 299) / 300);
        assertFalse(gate.hasPass(id, alice));
        vm.warp(block.timestamp + 1 hours);
        assertTrue(gate.hasPass(id, alice));
    }

    function test_toppingUpLateDoesNotInheritTheAge() public {
        uint256 id = _create(admin, Gate.Kind.Lock, 100 ether, 30 days);
        vm.prank(alice);
        gate.lock(address(coin), 1 ether); // a tiny early lock...
        vm.warp(block.timestamp + 30 days);
        vm.prank(alice);
        gate.lock(address(coin), 99 ether); // ...then the real amount
        assertFalse(gate.hasPass(id, alice)); // weighted age is ~0.3 days, not 30
        (, , uint256 age) = gate.passOf(id, alice);
        assertEq(age, 30 days / 100);
    }

    function test_locksAreSharedAcrossGates_andCounted() public {
        uint256 a = _create(admin, Gate.Kind.Lock, 100 ether, 0);
        uint256 b = _create(dev, Gate.Kind.Lock, 500 ether, 1 days);
        vm.prank(alice);
        gate.lock(address(coin), 600 ether);
        vm.prank(bob);
        gate.lock(address(coin), 50 ether);
        assertTrue(gate.hasPass(a, alice));
        assertFalse(gate.hasPass(b, alice));
        vm.warp(block.timestamp + 1 days);
        assertTrue(gate.hasPass(b, alice));
        assertFalse(gate.hasPass(a, bob));
        assertEq(gate.totalLocked(address(coin)), 650 ether);
        assertEq(gate.lockers(address(coin)), 2);
        vm.prank(bob);
        gate.unlock(address(coin), 50 ether);
        assertEq(gate.lockers(address(coin)), 1);
        assertEq(gate.lockOf(address(coin), bob).since, 0);
        assertEq(gate.lockedCoinsOf(bob).length, 1);
        assertEq(gate.gatesForCoin(address(coin)).length, 2);
    }

    function test_linkCodes() public {
        uint256 id = _create(admin, Gate.Kind.Hold, 1 ether, 0);
        bytes32 code = keccak256("bot secret + discord user 42");
        assertFalse(gate.hasPassByCode(id, code));
        vm.prank(alice);
        gate.link(code);
        assertEq(gate.walletOf(code), alice);
        assertTrue(gate.hasPassByCode(id, code));
        // Nobody else can take it, and only Alice can release it.
        vm.prank(bob);
        vm.expectRevert(Gate.CodeTaken.selector);
        gate.link(code);
        vm.prank(bob);
        vm.expectRevert(Gate.NotYourCode.selector);
        gate.unlink(code);
        vm.prank(alice);
        gate.unlink(code);
        assertFalse(gate.hasPassByCode(id, code));
        vm.expectRevert(Gate.CodeTaken.selector);
        gate.link(bytes32(0));
    }

    function test_feeSplit_officialGates_andClaim() public {
        uint256 a = _create(admin, Gate.Kind.Hold, 1 ether, 0);
        uint256 b = _create(dev, Gate.Kind.Hold, 1 ether, 0);
        assertFalse(gate.getGate(a).official);
        assertTrue(gate.getGate(b).official); // made by the coin's creator
        // 0.02 each: half to the coin's creator, half to the vault.
        assertEq(gate.owed(dev), 0.02 ether);
        assertEq(address(vault).balance, 0.02 ether);
        uint256 before = dev.balance;
        vm.prank(alice);
        gate.claim(dev);
        assertEq(dev.balance - before, 0.02 ether);
        vm.expectRevert(Gate.NothingOwed.selector);
        gate.claim(dev);
        // Wrong fee
        vm.prank(admin);
        vm.expectRevert(abi.encodeWithSelector(Gate.WrongFee.selector, FEE));
        gate.createGate{value: 0}(address(coin), Gate.Kind.Hold, 1, 0, "");
    }

    function test_ownerUpdatesAndTransfers() public {
        uint256 id = _create(admin, Gate.Kind.Lock, 1 ether, 1 days);
        vm.prank(alice);
        vm.expectRevert(Gate.NotGateOwner.selector);
        gate.updateGate(id, 2 ether, 0, "x");
        vm.prank(admin);
        gate.updateGate(id, 2 ether, 2 days, "vip");
        Gate.GateInfo memory g = gate.getGate(id);
        assertEq(g.minAmount, 2 ether);
        assertEq(g.minAge, 2 days);
        assertEq(g.name, "vip");
        // Handing it to the coin's creator makes it official.
        vm.prank(admin);
        gate.transferGate(id, dev);
        assertTrue(gate.getGate(id).official);
        assertEq(gate.gatesOf(dev)[0], id);
        vm.prank(admin);
        vm.expectRevert(Gate.NotGateOwner.selector);
        gate.updateGate(id, 1, 0, "");
    }

    function test_validation() public {
        vm.startPrank(admin);
        vm.expectRevert(Gate.BadGate.selector);
        gate.createGate{value: FEE}(makeAddr("eoa"), Gate.Kind.Hold, 1, 0, "");
        vm.expectRevert(Gate.BadGate.selector);
        gate.createGate{value: FEE}(address(coin), Gate.Kind.Hold, 0, 0, "");
        vm.expectRevert(Gate.BadGate.selector);
        gate.createGate{value: FEE}(address(coin), Gate.Kind.Hold, 1, 1 days, ""); // age on a Hold gate
        vm.expectRevert(Gate.BadGate.selector);
        gate.createGate{value: FEE}(address(coin), Gate.Kind.Lock, 1, 366 days, "");
        vm.expectRevert(Gate.BadGate.selector);
        gate.createGate{value: FEE}(address(coin), Gate.Kind.Hold, 1, 0, "a name that is far too long to fit in forty-eight bytes");
        vm.stopPrank();
        vm.prank(alice);
        vm.expectRevert(Gate.BadAmount.selector);
        gate.lock(address(coin), 0);
        vm.prank(alice);
        vm.expectRevert(Gate.BadAmount.selector);
        gate.unlock(address(coin), 1);
        // Fee-on-transfer coins can't be locked (the lock would be short).
        TaxCoin tax = new TaxCoin();
        tax.mint(alice, 100 ether);
        vm.startPrank(alice);
        tax.approve(address(gate), type(uint256).max);
        vm.expectRevert(Gate.BadAmount.selector);
        gate.lock(address(tax), 100 ether);
        vm.stopPrank();
        // Settings
        vm.expectRevert(Gate.InvalidConfig.selector);
        gate.setSettings(1 ether + 1, 5000);
        vm.prank(alice);
        vm.expectRevert();
        gate.setSettings(0, 0);
        gate.setSettings(0, 0);
        vm.prank(admin);
        gate.createGate(address(coin), Gate.Kind.Hold, 1, 0, "free now");
    }

    /// Locked tokens always add up: the contract holds exactly the sum of every lock.
    function testFuzz_locksAddUp(uint96 a, uint96 b, uint96 c, uint32 dt) public {
        uint256 x = bound(a, 1, 1000 ether);
        uint256 y = bound(b, 1, 1000 ether);
        vm.prank(alice);
        gate.lock(address(coin), x);
        vm.warp(block.timestamp + bound(dt, 0, 400 days));
        vm.prank(bob);
        gate.lock(address(coin), y);
        uint256 z = bound(c, 0, x);
        if (z > 0) {
            vm.prank(alice);
            gate.unlock(address(coin), z);
        }
        assertEq(coin.balanceOf(address(gate)), x - z + y);
        assertEq(gate.totalLocked(address(coin)), x - z + y);
        assertEq(coin.balanceOf(alice) + coin.balanceOf(bob) + coin.balanceOf(address(gate)), 2000 ether);
        assertLe(gate.lockOf(address(coin), bob).since, block.timestamp);
    }

    function _two(address p, address q) internal pure returns (address[] memory r) {
        r = new address[](2);
        r[0] = p;
        r[1] = q;
    }
}
