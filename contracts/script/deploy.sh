#!/usr/bin/env bash
#
# Deploy the escrow and associate it with the settlement token.
#
# Two commands rather than one, for a reason worth knowing: `forge script`
# builds its transaction list by executing the script locally first, and the
# local EVM has no HTS precompile at 0x167. Any call to it therefore fails in
# simulation no matter how the broadcast is flagged. `cast send` signs and
# sends without executing, so the association goes as a raw transaction.
set -euo pipefail
cd "$(dirname "$0")/.."
# Read the file rather than source it. A .env is data, and sourcing it hands
# whatever is in it to the shell as code.
env_of() { grep -a "^$1=" .env | head -1 | cut -d= -f2- | tr -d '\r'; }
RPC="${1:-$(env_of HEDERA_TESTNET_RPC)}"
PRIVATE_KEY=$(env_of PRIVATE_KEY)
USDC_ADDRESS=$(env_of USDC_ADDRESS)

echo "deploying…"
forge script script/Deploy.s.sol:Deploy --rpc-url "$RPC" --private-key "$PRIVATE_KEY" --broadcast --slow >/dev/null
CHAIN=$(cast chain-id --rpc-url "$RPC")
ESCROW=$(python3 -c "
import json
r = json.load(open('broadcast/Deploy.s.sol/$CHAIN/run-latest.json'))
print([t['contractAddress'] for t in r['transactions'] if t['transactionType']=='CREATE'][-1])
")
echo "PromoDeal $ESCROW"

echo "associating with $USDC_ADDRESS…"
cast send --rpc-url "$RPC" --private-key "$PRIVATE_KEY" "$ESCROW" "associate()" >/dev/null
echo "associated"

node script/record.mjs "$CHAIN"
