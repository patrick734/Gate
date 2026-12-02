# Gate ($GATE)

Holder passes for any coin launched on Montra on **Elysium mainnet** (chain 99901). Anyone can create a gate (a holder
rule) for a coin. Discord and Telegram bots, sites and contracts can then check who has a pass, with one contract call
or one HTTPS request.

| Folder | What's in it |
|---|---|
| `contracts/` | Foundry: `Gate`, `GateFeeVault`, tests (incl. a fuzz test on locks and a fork test on $ROOM), deploy and verify scripts |
| `web/` | Next.js site: gates per coin with your pass status, create gates, lock and unlock, link a bot code, check any pass, and the `/api/pass` endpoint |
| `brand/` | Token image, X profile picture and banner |

## The contract

- **Gates.** `createGate(coin, kind, minAmount, minAge, name)` takes `createFee` HYPE. Gates made by the coin's own
  `creator()` are marked `official`.
  - **Hold** (kind 0): a pass while the wallet's balance plus what it has locked here is at least `minAmount`.
  - **Lock** (kind 1): a pass while the wallet has at least `minAmount` locked here, for at least `minAge` seconds.
    Locked tokens can't be in two wallets at once, and the age can't be faked.
- **Locks.** `lock(coin, amount)` and `unlock(coin, amount)`.
  - Locks are per coin, shared by every gate on it, and can be unlocked any time.
  - Adding to a lock moves its start forward in proportion, so a tiny early lock can't lend its age to a big late one.
  - Fee-on-transfer coins are refused.
- **Linking.** A bot gives a user a one-time code, and the user sends `link(keccak256(code))` from their wallet.
  - Codes can be claimed once and released only by their wallet (`unlink`).
  - Only the bot knows which account a code belongs to.
- **Checks.** `hasPass(gate, wallet)`, `hasPassByCode(gate, codeHash)`, `hasPasses(gate, wallets)`, and
  `passOf(gate, wallet)` (which returns pass, amount and lock age).
- **Fees.** Creating a gate costs 0.02 HYPE by default (capped at 1). Half goes to the coin's creator (claimable,
  anyone can trigger it, always pays the creator) and the rest to the fee vault. Locking, linking and checking are
  free. The owner can change only the fee and that split.
- **Reading.** `gateCount`, `getGate`, `getGates`, `gatesForCoin`, `gatesOf`, `lockOf`, `lockedCoinsOf`,
  `totalLocked`, `lockers`, `walletOf`.

## The pass API

`GET /api/pass?gate=ID&wallet=0x…` or `GET /api/pass?gate=ID&code=TEXT` returns
`{ pass, wallet, amount, lockedFor, gate: { id, name, coin, kind, minAmount, minAge, official } }`. Amounts are
strings in the coin's smallest unit. It sends CORS `*` and caches for 15 seconds. Bad requests get 400, and a gate
that doesn't exist gets 404.

## Tests

```bash
cd contracts && npm install && forge test        # 9 tests incl. fuzz: locked tokens always add up
ELYSIUM_RPC_URL=https://rpc.elysium.kinetiq.xyz forge test --match-contract GateFork -vv   # real $ROOM
cd ../web && npm install && npm run typecheck && npm run build
```

The site was also tested end to end on a fork of Elysium with $ROOM, using browser wallets:
- an admin created a Hold gate (0.1% of supply) and a Lock gate (0.05% for 1 day), and $ROOM's creator was owed 0.02
  HYPE;
- the fan had a Hold pass straight away but no Lock pass;
- the fan locked 600K $ROOM and linked the bot code `GATE-TEST-7F3K`;
- a day later the home page's check by code, and `/api/pass`, both said the fan had a pass;
- a second wallet reusing the code was told it was taken;
- after unlocking, the API answered `pass: false`;
- the API returned 404 for a missing gate and 400 for bad requests;
- no page errors, and no horizontal overflow on a phone.

## Launch runbook

1. **Deploy** from a fresh wallet: `forge script script/Deploy.s.sol --rpc-url https://rpc.elysium.kinetiq.xyz --broadcast --account <keystore>`.
   Optional env: `OWNER`, `TREASURY`, `CREATE_FEE`, `CREATOR_SHARE_BPS`.
2. **Verify**: `OWNER=0x… ./script/verify.sh <vault> <gate>`.
3. **Fill in `web/src/config/site.ts`** (`gate`, `feeVault`, `deployBlock`) and put the site on Vercel (root `web`).
   Set `NEXT_PUBLIC_SITE_URL` to the site's address so the API examples and check links point at it.
4. **Before launching $GATE**: `python3 tools/launch-check.py bots` from the Flip repo; afterwards its `report` command.
5. **After $GATE launches**: set `addresses.token`, then create $GATE's own official gate from its page with the
   launching wallet.
