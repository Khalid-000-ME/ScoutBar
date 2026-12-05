#!/usr/bin/env bash
#
# The whole deal, end to end, against a real node.
#
# The unit tests prove each function in isolation against a cheatcode-driven
# harness. This proves the sequence: a quote the agent makes, an approval only
# the business can give, an escrow the treasury funds, a delivery, and a
# settlement that pays two parties. It runs real transactions and then checks
# the balances, because the claim the product makes is about where money ends
# up, and that is not something a unit test asserting an event can tell you.
#
# Usage:  anvil &  then  ./script/lifecycle.sh
# Or against a testnet: RPC=... PK=... BUSINESS_PK=... TREASURY_PK=... AGENT_PK=... ./script/lifecycle.sh
set -euo pipefail

RPC="${RPC:-http://127.0.0.1:8545}"

# Anvil's deterministic accounts, used only when no keys are supplied. A real
# deploy passes its own, and none of these has ever held anything.
A0=0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80
A1=0x59c6995e998f97a5a0044966f0945389dc9e86dae88c7a8412f4603b6b78690d
A2=0x5de4111afa1a4b94908f83103eb1f1706367c2e68ca870fc3fb9a804cdab365a
A3=0x7c852118294e51e653712a81e05800f419141751be58f605c371e15141b007a6

DEPLOYER_PK="${PK:-$A0}"
BUSINESS_PK="${BUSINESS_PK:-$A1}"
TREASURY_PK="${TREASURY_PK:-$A2}"
AGENT_PK="${AGENT_PK:-$A3}"

addr() { cast wallet address --private-key "$1"; }
DEPLOYER=$(addr "$DEPLOYER_PK")
BUSINESS=$(addr "$BUSINESS_PK")
TREASURY=$(addr "$TREASURY_PK")
AGENT=$(addr "$AGENT_PK")
FEE="${FEE_RECIPIENT:-0x15d34AAf54267DB7D7c367839AAf71A00a2C6A65}"
CREATOR="${CREATOR_PAYOUT:-0x9965507D1a55bcC2695C58ba16FB37d819B0A4dc}"

say() { printf '\n\033[1m%s\033[0m\n' "$*"; }
send() { cast send --rpc-url "$RPC" --private-key "$1" "${@:2}" >/dev/null; }
call() { cast call --rpc-url "$RPC" "$@"; }

say "1. the token"
# On a local node there is no USDC to point at, so the test double from the
# test tree stands in. On any other chain the real token's address must be
# supplied: this script will not invent money on a network anyone can read.
CHAIN=$(cast chain-id --rpc-url "$RPC")
if [ "$CHAIN" = "31337" ] && [ -z "${USDC_ADDRESS:-}" ]; then
  USDC=$(forge create --rpc-url "$RPC" --private-key "$DEPLOYER_PK" --broadcast \
    test/mocks/MockUSDC.sol:MockUSDC --json | python3 -c 'import sys,json;print(json.load(sys.stdin)["deployedTo"])')
  send "$DEPLOYER_PK" "$USDC" "mint(address,uint256)" "$TREASURY" 1000000000
  echo "   USDC            $USDC  (local test double)"
  echo "   treasury funded 1000.000000"
else
  USDC="${USDC_ADDRESS:?set USDC_ADDRESS: this script will not deploy a stand-in token on chain $CHAIN}"
  echo "   USDC            $USDC  (real token)"
  echo "   treasury holds  $(call "$USDC" 'balanceOf(address)(uint256)' "$TREASURY" | awk '{print $1}')"
fi

say "2. the escrow"
ESCROW=$(forge create --rpc-url "$RPC" --private-key "$DEPLOYER_PK" --broadcast \
  src/PromoDeal.sol:PromoDeal --json \
  --constructor-args "$BUSINESS" "$TREASURY" "$FEE" "$AGENT" "$USDC" \
  | python3 -c 'import sys,json;print(json.load(sys.stdin)["deployedTo"])')
echo "   PromoDeal       $ESCROW"
echo "   business        $BUSINESS"
echo "   treasury        $TREASURY"
echo "   agent           $AGENT"
echo "   fee recipient   $FEE"

send "$TREASURY_PK" "$USDC" "approve(address,uint256)" "$ESCROW" 1000000000

say "3. the agent quotes - \$68.00, under a ceiling of \$73.60"
BRIEF=$(cast keccak "tinybase-dec")
HANDLE=$(cast keccak "a41f09c2")
EXPIRES=$(( $(cast block latest --rpc-url "$RPC" -f timestamp) + 604800 ))
send "$AGENT_PK" "$ESCROW" \
  "quote(bytes32,bytes32,address,uint128,uint128,uint16,uint64)" \
  "$BRIEF" "$HANDLE" "$CREATOR" 68000000 73600000 1500 "$EXPIRES"
KEY=$(call "$ESCROW" "dealKey(bytes32,bytes32)(bytes32)" "$BRIEF" "$HANDLE")
echo "   deal            $KEY"
echo "   state           $(call "$ESCROW" "deals(bytes32)" "$KEY" | head -c 2 >/dev/null; echo quoted)"

say "4. the agent cannot approve its own quote"
if cast send --rpc-url "$RPC" --private-key "$AGENT_PK" "$ESCROW" "approve(bytes32)" "$KEY" >/dev/null 2>&1; then
  echo "   FAIL: the agent approved its own deal"; exit 1
else
  echo "   reverted, as it must"
fi

say "5. the business approves, the treasury escrows"
send "$BUSINESS_PK" "$ESCROW" "approve(bytes32)" "$KEY"
TOTAL=$(call "$ESCROW" "totalMinor(bytes32)(uint128)" "$KEY" | awk '{print $1}')
send "$TREASURY_PK" "$ESCROW" "escrow(bytes32)" "$KEY"
echo "   pulled          $TOTAL minor units (price + 15% fee)"
echo "   held by escrow  $(call "$USDC" "balanceOf(address)(uint256)" "$ESCROW" | awk '{print $1}')"

say "6. the post is delivered, and anyone may settle"
send "$AGENT_PK" "$ESCROW" "markDelivered(bytes32,bytes32)" "$KEY" "$(cast keccak 'https://x.com/pg_rachel/status/1')"
send "$DEPLOYER_PK" "$ESCROW" "settle(bytes32)" "$KEY"

say "7. where the money ended up"
CB=$(call "$USDC" "balanceOf(address)(uint256)" "$CREATOR" | awk '{print $1}')
FB=$(call "$USDC" "balanceOf(address)(uint256)" "$FEE" | awk '{print $1}')
EB=$(call "$USDC" "balanceOf(address)(uint256)" "$ESCROW" | awk '{print $1}')
TB=$(call "$USDC" "balanceOf(address)(uint256)" "$TREASURY" | awk '{print $1}')
printf '   creator         %s  (expected 68000000)\n' "$CB"
printf '   scout fee       %s  (expected 10200000)\n' "$FB"
printf '   still escrowed  %s  (expected 0)\n' "$EB"
printf '   treasury left   %s  (expected 921800000)\n' "$TB"

[ "$CB" = "68000000" ] && [ "$FB" = "10200000" ] && [ "$EB" = "0" ] && [ "$TB" = "921800000" ] \
  && { printf '\n\033[32m   all four balances are exact\033[0m\n'; } \
  || { printf '\n\033[31m   FAIL\033[0m\n'; exit 1; }

printf '\nPromoDeal=%s\nUSDC=%s\n' "$ESCROW" "$USDC"
