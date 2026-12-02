#!/usr/bin/env bash
# Verifies the Gate contracts on the Elysium explorer (Blockscout).
#
#   OWNER=0x… ./script/verify.sh <vault> <gate>
# The other constructor values default to what the deploy script used.
set -euo pipefail
cd "$(dirname "$0")/.."
VAULT=${1:?Usage: OWNER=0x… ./script/verify.sh <vault> <gate>}
GATE=${2:?}
OWNER=${OWNER:?Set OWNER to the owner (the deployer by default)}
TREASURY=${TREASURY:-$OWNER}
V=(--chain 99901 --verifier blockscout --verifier-url https://elysium.kinetiq.xyz/api/ --watch)
forge verify-contract "$VAULT" src/GateFeeVault.sol:GateFeeVault "${V[@]}" --constructor-args "$(cast abi-encode 'constructor(address,address)' "$OWNER" "$TREASURY")"
forge verify-contract "$GATE" src/Gate.sol:Gate "${V[@]}" --constructor-args "$(cast abi-encode 'constructor(address,address,uint256,uint16)' "$OWNER" "$VAULT" "${CREATE_FEE:-20000000000000000}" "${CREATOR_SHARE_BPS:-5000}")"
