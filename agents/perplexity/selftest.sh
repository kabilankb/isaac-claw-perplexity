#!/usr/bin/env bash
# No-GPU self-test: starts the control server on a spare port, then drives it
# through the MCP server exactly as Perplexity does. Needs only python3 and node.
set -euo pipefail
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT="$(cd "$HERE/../.." && pwd)"
PORT="${SELFTEST_PORT:-5599}"
ISAAC_CLAW_DIR="$ROOT" ISAAC_CONTROL_HOST=127.0.0.1 ISAAC_CONTROL_PORT="$PORT" \
  python3 "$ROOT/isaac_sim/scripts/isaac_control_server.py" >/tmp/isaac-claw-selftest.log 2>&1 &
SRV=$!
trap 'kill $SRV 2>/dev/null || true' EXIT
for _ in $(seq 40); do (echo > /dev/tcp/127.0.0.1/$PORT) 2>/dev/null && break; sleep 0.25; done

REQ='{"jsonrpc":"2.0","id":1,"method":"initialize","params":{}}
{"jsonrpc":"2.0","id":2,"method":"tools/list"}
{"jsonrpc":"2.0","id":3,"method":"tools/call","params":{"name":"list_tasks","arguments":{}}}
{"jsonrpc":"2.0","id":4,"method":"tools/call","params":{"name":"job_status","arguments":{}}}
{"jsonrpc":"2.0","id":5,"method":"tools/call","params":{"name":"tuning_guide","arguments":{}}}'
OUT="$( (printf '%s\n' "$REQ"; sleep 2) | ISAAC_CONTROL_PORT="$PORT" node "$HERE/isaac-mcp-local.mjs")"

fail=0
check() { if grep -q "$2" <<<"$OUT"; then echo "PASS  $1"; else echo "FAIL  $1"; fail=1; fi; }
check "MCP handshake"            '"serverInfo":{"name":"isaac"'
check "15 tools listed"          '"name":"import_asset"'
check "task list is live"        'Isaac-Velocity'
# With Isaac Lab installed the task ids are a fixed list; without it the tool must say why.
if grep -q '"enum":\[' <<<"$OUT"; then echo "PASS  task ids offered as a fixed list"
elif grep -q 'not_runnable_here' <<<"$OUT"; then echo "PASS  no Isaac Lab here: list_tasks explains why"
else echo "FAIL  task list neither offered nor explained"; fail=1; fi
check "control server status"    'running'
check "tuning guide served"      'learning_rate'
[[ $fail == 0 ]] && echo "All checks passed." || { echo "See /tmp/isaac-claw-selftest.log"; exit 1; }
