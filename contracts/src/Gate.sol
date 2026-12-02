// SPDX-License-Identifier: MIT
pragma solidity 0.8.26;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {Ownable, Ownable2Step} from "@openzeppelin/contracts/access/Ownable2Step.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";

/// @notice Montra coins expose the wallet that launched them.
interface ICreatorToken {
    function creator() external view returns (address);
}

/**
 * @title Gate
 * @notice Holder passes for any coin launched on Montra, for Discord and Telegram bots, sites and other contracts to
 *         check on-chain.
 *
 *         Anyone can create a gate for a coin (a community admin, or the coin's own team, whose gates are marked
 *         official). A gate is one of two kinds:
 *          - Hold: a wallet has a pass while it holds at least `minAmount` of the coin (wallet balance plus anything
 *            it has locked here). Simple, but a balance can be borrowed for a moment.
 *          - Lock: a wallet has a pass while it has at least `minAmount` locked here, for at least `minAge` seconds.
 *            Locked tokens can't be in two wallets at once, and the age can't be faked. Unlock any time; the pass
 *            goes with it.
 *
 *         Locks are per coin and shared by every gate on that coin. Adding to a lock moves its start time forward
 *         in proportion (a weighted average), so topping up late doesn't inherit the old lock's age.
 *
 *         Linking accounts: a bot gives a user a random one-time code; the user sends `link(code)` from their wallet.
 *         The bot then checks `hasPassByCode(gate, code)`. Codes can't be claimed twice, and only the bot knows which
 *         account a code belongs to.
 *
 *         Creating a gate costs `createFee` HYPE (capped by MAX_CREATE_FEE); `creatorShareBps` of it is credited to
 *         the coin's creator (claimable), the rest goes to the fee vault. Locking, linking and checking are free.
 */
contract Gate is Ownable2Step, ReentrancyGuard {
    using SafeERC20 for IERC20;

    uint256 public constant BPS = 10_000;
    uint256 public constant MAX_CREATE_FEE = 1 ether;
    uint256 public constant MAX_MIN_AGE = 365 days;
    uint256 public constant MAX_NAME = 48;

    enum Kind {
        Hold,
        Lock
    }

    struct GateInfo {
        address coin;
        address owner;
        Kind kind;
        bool official;
        uint40 createdAt;
        /// @notice Lock gates: how long the lock must have been held, in seconds.
        uint40 minAge;
        uint256 minAmount;
        string name;
    }

    struct LockInfo {
        uint256 amount;
        /// @notice Weighted start time of the lock (0 when nothing is locked).
        uint40 since;
    }

    address payable public immutable feeVault;
    uint256 public createFee;
    uint16 public creatorShareBps;

    GateInfo[] private _gates;
    mapping(address coin => uint256[]) private _byCoin;
    mapping(address owner => uint256[]) private _byOwner;
    mapping(address coin => mapping(address wallet => LockInfo)) private _locks;
    mapping(address coin => uint256) public totalLocked;
    mapping(address coin => uint256) public lockers;
    mapping(address wallet => address[]) private _lockedCoins;
    mapping(address coin => mapping(address wallet => bool)) private _everLocked;
    /// @notice Which wallet claimed a link code (zero = unclaimed).
    mapping(bytes32 code => address) public walletOf;
    mapping(address wallet => uint256) public owed;
    mapping(address wallet => uint256) public earned;

    event GateCreated(
        uint256 indexed id, address indexed coin, address indexed owner, Kind kind, uint256 minAmount, uint40 minAge, bool official
    );
    event GateUpdated(uint256 indexed id, uint256 minAmount, uint40 minAge, string name);
    event GateOwnerSet(uint256 indexed id, address owner);
    event Locked(address indexed coin, address indexed wallet, uint256 amount, uint256 total, uint40 since);
    event Unlocked(address indexed coin, address indexed wallet, uint256 amount, uint256 total);
    event Linked(bytes32 indexed code, address indexed wallet);
    event Unlinked(bytes32 indexed code, address indexed wallet);
    event Claimed(address indexed wallet, uint256 amount);
    event SettingsSet(uint256 createFee, uint16 creatorShareBps);

    error InvalidConfig();
    error BadGate();
    error NotGateOwner();
    error WrongFee(uint256 fee);
    error BadAmount();
    error CodeTaken();
    error NotYourCode();
    error NothingOwed();
    error TransferFailed();

    constructor(address owner_, address payable feeVault_, uint256 createFee_, uint16 creatorShareBps_) Ownable(owner_) {
        if (feeVault_ == address(0)) revert InvalidConfig();
        feeVault = feeVault_;
        _set(createFee_, creatorShareBps_);
    }

    // ------------------------------------------------------------------ gates

    /// @notice Creates a gate on `coin`. Send exactly `createFee`. `minAge` must be 0 for Hold gates.
    function createGate(address coin, Kind kind, uint256 minAmount, uint40 minAge, string calldata name)
        external
        payable
        nonReentrant
        returns (uint256 id)
    {
        if (coin.code.length == 0 || minAmount == 0 || bytes(name).length > MAX_NAME) revert BadGate();
        if (kind == Kind.Hold ? minAge != 0 : minAge > MAX_MIN_AGE) revert BadGate();
        if (msg.value != createFee) revert WrongFee(createFee);
        address creator = _creatorOf(coin);
        id = _gates.length;
        _gates.push(
            GateInfo({
                coin: coin,
                owner: msg.sender,
                kind: kind,
                official: creator != address(0) && creator == msg.sender,
                createdAt: uint40(block.timestamp),
                minAge: minAge,
                minAmount: minAmount,
                name: name
            })
        );
        _byCoin[coin].push(id);
        _byOwner[msg.sender].push(id);
        emit GateCreated(id, coin, msg.sender, kind, minAmount, minAge, creator == msg.sender);
        emit GateUpdated(id, minAmount, minAge, name);

        uint256 fee = msg.value;
        if (fee != 0) {
            uint256 cut;
            if (creator != address(0)) {
                cut = (fee * creatorShareBps) / BPS;
                owed[creator] += cut;
                earned[creator] += cut;
            }
            if (fee - cut != 0) _sendHype(feeVault, fee - cut);
        }
    }

    /// @notice Changes your gate's minimum, lock age and name. Its coin and kind stay fixed.
    function updateGate(uint256 id, uint256 minAmount, uint40 minAge, string calldata name) external {
        GateInfo storage g = _gates[id];
        if (msg.sender != g.owner) revert NotGateOwner();
        if (minAmount == 0 || bytes(name).length > MAX_NAME) revert BadGate();
        if (g.kind == Kind.Hold ? minAge != 0 : minAge > MAX_MIN_AGE) revert BadGate();
        g.minAmount = minAmount;
        g.minAge = minAge;
        g.name = name;
        emit GateUpdated(id, minAmount, minAge, name);
    }

    /// @notice Hands your gate to another wallet. It stays official only if that wallet is the coin's creator.
    function transferGate(uint256 id, address to) external {
        GateInfo storage g = _gates[id];
        if (msg.sender != g.owner) revert NotGateOwner();
        if (to == address(0)) revert BadGate();
        g.owner = to;
        g.official = _creatorOf(g.coin) == to;
        _byOwner[to].push(id);
        emit GateOwnerSet(id, to);
    }

    // ------------------------------------------------------------------ locks

    /// @notice Locks `amount` of `coin` (approve first). Counts toward every Lock gate on that coin.
    function lock(address coin, uint256 amount) external nonReentrant {
        if (amount == 0) revert BadAmount();
        uint256 before = IERC20(coin).balanceOf(address(this));
        IERC20(coin).safeTransferFrom(msg.sender, address(this), amount);
        if (IERC20(coin).balanceOf(address(this)) - before != amount) revert BadAmount();
        LockInfo storage l = _locks[coin][msg.sender];
        if (l.amount == 0) {
            l.since = uint40(block.timestamp);
            lockers[coin] += 1;
        } else {
            // Weighted average start: the new tokens are 0 seconds old.
            l.since = uint40((uint256(l.since) * l.amount + block.timestamp * amount) / (l.amount + amount));
        }
        l.amount += amount;
        totalLocked[coin] += amount;
        if (!_everLocked[coin][msg.sender]) {
            _everLocked[coin][msg.sender] = true;
            _lockedCoins[msg.sender].push(coin);
        }
        emit Locked(coin, msg.sender, amount, l.amount, l.since);
    }

    /// @notice Unlocks `amount` of your locked `coin`. What stays locked keeps its age.
    function unlock(address coin, uint256 amount) external nonReentrant {
        LockInfo storage l = _locks[coin][msg.sender];
        if (amount == 0 || amount > l.amount) revert BadAmount();
        l.amount -= amount;
        totalLocked[coin] -= amount;
        if (l.amount == 0) {
            l.since = 0;
            lockers[coin] -= 1;
        }
        IERC20(coin).safeTransfer(msg.sender, amount);
        emit Unlocked(coin, msg.sender, amount, l.amount);
    }

    // ------------------------------------------------------------------ links

    /// @notice Claims a one-time code a bot gave you, linking your account there to this wallet.
    function link(bytes32 code) external {
        if (code == bytes32(0) || walletOf[code] != address(0)) revert CodeTaken();
        walletOf[code] = msg.sender;
        emit Linked(code, msg.sender);
    }

    /// @notice Releases a code you claimed (the bot will then see the account as unlinked).
    function unlink(bytes32 code) external {
        if (walletOf[code] != msg.sender) revert NotYourCode();
        walletOf[code] = address(0);
        emit Unlinked(code, msg.sender);
    }

    // ------------------------------------------------------------------ checks

    /// @notice Whether `wallet` holds a pass for gate `id` right now.
    function hasPass(uint256 id, address wallet) public view returns (bool ok) {
        (ok,,) = passOf(id, wallet);
    }

    /// @notice Whether the wallet that claimed `code` holds a pass for gate `id` (false if the code is unclaimed).
    function hasPassByCode(uint256 id, bytes32 code) external view returns (bool) {
        address w = walletOf[code];
        return w != address(0) && hasPass(id, w);
    }

    /**
     * @notice A wallet's standing for gate `id`: whether it has a pass, the amount that counts (balance + locked for
     *         Hold gates, locked for Lock gates) and how long its lock has been held (0 for none).
     */
    function passOf(uint256 id, address wallet) public view returns (bool ok, uint256 amount, uint256 age) {
        GateInfo storage g = _gates[id];
        LockInfo storage l = _locks[g.coin][wallet];
        age = l.amount == 0 ? 0 : block.timestamp - l.since;
        if (g.kind == Kind.Hold) {
            amount = _balanceOf(g.coin, wallet) + l.amount;
            ok = amount >= g.minAmount;
        } else {
            amount = l.amount;
            ok = amount >= g.minAmount && age >= g.minAge;
        }
    }

    /// @notice hasPass for many wallets at once.
    function hasPasses(uint256 id, address[] calldata wallets) external view returns (bool[] memory out) {
        out = new bool[](wallets.length);
        for (uint256 i; i < wallets.length; ++i) {
            out[i] = hasPass(id, wallets[i]);
        }
    }

    // ------------------------------------------------------------------ views

    function gateCount() external view returns (uint256) {
        return _gates.length;
    }

    function getGate(uint256 id) external view returns (GateInfo memory) {
        return _gates[id];
    }

    function getGates(uint256[] calldata ids) external view returns (GateInfo[] memory out) {
        out = new GateInfo[](ids.length);
        for (uint256 i; i < ids.length; ++i) {
            out[i] = _gates[ids[i]];
        }
    }

    function gatesForCoin(address coin) external view returns (uint256[] memory) {
        return _byCoin[coin];
    }

    /// @notice Gates `owner_` has created or been handed (a gate handed on stays listed for its earlier owner).
    function gatesOf(address owner_) external view returns (uint256[] memory) {
        return _byOwner[owner_];
    }

    function lockOf(address coin, address wallet) external view returns (LockInfo memory) {
        return _locks[coin][wallet];
    }

    /// @notice Every coin `wallet` has ever locked (it may have 0 locked now).
    function lockedCoinsOf(address wallet) external view returns (address[] memory) {
        return _lockedCoins[wallet];
    }

    // ------------------------------------------------------------------ fees

    /// @notice Sends a creator their share of gate fees. Anyone may call it; it always pays that wallet.
    function claim(address wallet) external nonReentrant returns (uint256 amount) {
        amount = owed[wallet];
        if (amount == 0) revert NothingOwed();
        owed[wallet] = 0;
        _sendHype(wallet, amount);
        emit Claimed(wallet, amount);
    }

    function setSettings(uint256 createFee_, uint16 creatorShareBps_) external onlyOwner {
        _set(createFee_, creatorShareBps_);
    }

    // --------------------------------------------------------------- internal

    function _set(uint256 createFee_, uint16 creatorShareBps_) private {
        if (createFee_ > MAX_CREATE_FEE || creatorShareBps_ > BPS) revert InvalidConfig();
        createFee = createFee_;
        creatorShareBps = creatorShareBps_;
        emit SettingsSet(createFee_, creatorShareBps_);
    }

    function _balanceOf(address coin, address wallet) private view returns (uint256) {
        (bool ok, bytes memory data) = coin.staticcall(abi.encodeCall(IERC20.balanceOf, (wallet)));
        return ok && data.length >= 32 ? abi.decode(data, (uint256)) : 0;
    }

    function _creatorOf(address coin) private view returns (address) {
        try ICreatorToken(coin).creator() returns (address c) {
            return c;
        } catch {
            return address(0);
        }
    }

    function _sendHype(address to, uint256 amount) private {
        (bool ok,) = to.call{value: amount}("");
        if (!ok) revert TransferFailed();
    }
}
